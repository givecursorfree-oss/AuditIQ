import fs from 'fs';
import prisma from './prisma.js';
import logger from './logger.js';
import { extractTextFromFile } from './tika.js';
import { upsertDocument, deleteDocument, ensureCollection, indexedIds, createMissingDocuments } from './typesense.js';

const recent = new Set<string>();
const indexingQueue = new Set<string>();
let processing = false;

export function enqueueDocumentIndex(documentId: string, urgent = true): void {
  if (urgent) {
    indexingQueue.delete(documentId);
    recent.add(documentId);
  } else if (!recent.has(documentId)) indexingQueue.add(documentId);
  void drainIndexQueue();
}

async function drainIndexQueue(): Promise<void> {
  if (processing) return;
  processing = true;

  while (recent.size || indexingQueue.size) {
    const queue = recent.size ? recent : indexingQueue;
    const id = queue.values().next().value as string;
    queue.delete(id);
    try {
      await indexDocument(id);
    } catch (err) {
      logger.error('Document index failed', { documentId: id, error: (err as Error).message });
    }
  }

  processing = false;
}

export async function indexDocument(documentId: string): Promise<void> {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      uploadedBy: { select: { firstName: true, lastName: true } },
      engagement: { select: { clientId: true } },
    },
  });

  if (!doc || !doc.firmId) {
    await prisma.document.update({
      where: { id: documentId },
      data: { indexStatus: 'SKIPPED' },
    }).catch(() => undefined);
    return;
  }

  if (!doc.storagePath || !fs.existsSync(doc.storagePath)) {
    await prisma.document.update({
      where: { id: documentId },
      data: { indexStatus: 'FAILED' },
    });
    return;
  }

  let text = doc.ocrText || '';
  if (!text || !doc.isOcrProcessed) {
    text = await extractTextFromFile(doc.storagePath, doc.mimeType);
  }

  const uploadedByName = doc.uploadedBy
    ? `${doc.uploadedBy.firstName} ${doc.uploadedBy.lastName}`
    : undefined;

  const searchableText = text.trim() || doc.originalName;

  const indexed = await upsertDocument(doc.firmId, {
    id: doc.id,
    firm_id: doc.firmId,
    engagement_id: doc.engagementId ?? undefined,
    client_id: doc.clientId ?? doc.engagement?.clientId ?? undefined,
    original_name: doc.originalName,
    folder: doc.folder,
    category: doc.category ?? undefined,
    visibility: doc.visibility,
    source: doc.source,
    content: searchableText,
    uploaded_by_name: uploadedByName,
    created_at: Math.floor(doc.createdAt.getTime() / 1000),
  });

  const updated = await prisma.document.updateMany({
    where: { id: documentId, firmId: doc.firmId, storagePath: doc.storagePath },
    data: {
      ocrText: text.slice(0, 500_000),
      isOcrProcessed: true,
      // MySQL ocrText powers search when Typesense is down; do not mark FAILED if only Typesense failed.
      indexStatus: searchableText.length > 0 ? 'INDEXED' : 'FAILED',
      indexedAt: new Date(),
    },
  });

  if (!updated.count) {
    await deleteDocument(doc.firmId, documentId);
    return;
  }
  if (!indexed && searchableText.length > 0) {
    logger.info('Document text indexed in database; Typesense unavailable', { documentId });
  }
}

export async function removeDocumentFromIndex(
  firmId: string | null,
  documentId: string
): Promise<void> {
  recent.delete(documentId);
  indexingQueue.delete(documentId);
  if (firmId) {
    await deleteDocument(firmId, documentId);
  }
}

/** Queue documents that need text extraction / search indexing (startup + after deploy). */
export async function queuePendingDocumentIndexing(
  limit = 500,
  firmId?: string
): Promise<number> {
  const docs = await prisma.document.findMany({
    where: {
      ...(firmId ? { firmId } : { firmId: { not: null } }),
      OR: [
        { indexStatus: 'PENDING' },
        { indexStatus: 'FAILED' },
        { isOcrProcessed: false },
        { ocrText: null },
        { ocrText: '' },
      ],
    },
    select: { id: true },
    take: limit,
    orderBy: { createdAt: 'desc' },
  });
  for (const d of docs) {
    enqueueDocumentIndex(d.id, false);
  }
  if (docs.length > 0) {
    logger.info(`Queued ${docs.length} document(s) for search indexing`);
  }
  return docs.length;
}

/** Re-index all documents for a firm (admin / post-migration). */
export async function reindexFirmDocuments(firmId: string): Promise<number> {
  const docs = await prisma.document.findMany({
    where: { firmId },
    select: { id: true },
  });
  for (const d of docs) {
    enqueueDocumentIndex(d.id, false);
  }
  return docs.length;
}


let reconciling = false;
export async function reconcileDocumentIndex() {
  if (reconciling) return;
  reconciling = true;
  try {
    for (const { id: firmId } of await prisma.firm.findMany({ select: { id: true } })) {
      if (!(await ensureCollection(firmId)).ready) continue;
      const ids = await indexedIds(firmId);
      const rows = await prisma.document.findMany({ where: { firmId }, select: { id: true, storagePath: true, isOcrProcessed: true } });
      const missing: string[] = [];
      for (const row of rows) {
        if (!row.storagePath || !fs.existsSync(row.storagePath)) continue;
        if (!ids.delete(row.id)) missing.push(row.id);
        else if (!row.isOcrProcessed) enqueueDocumentIndex(row.id, false);
      }
      for (const id of ids) {
        const live = await prisma.document.findFirst({ where: { id, firmId }, select: { storagePath: true } });
        if (!live || !live.storagePath || !fs.existsSync(live.storagePath)) await deleteDocument(firmId, id);
      }
      for (let i = 0; i < missing.length; i += 25) {
        const batch = await prisma.document.findMany({
          where: { firmId, id: { in: missing.slice(i, i + 25) } },
          select: { id: true, engagementId: true, clientId: true, originalName: true, folder: true,
            category: true, visibility: true, source: true, createdAt: true, ocrText: true, isOcrProcessed: true },
        });
        await createMissingDocuments(firmId, batch.map(d => ({
          id: d.id, firm_id: firmId, engagement_id: d.engagementId ?? undefined,
          client_id: d.clientId ?? undefined, original_name: d.originalName, folder: d.folder,
          category: d.category ?? undefined, visibility: d.visibility, source: d.source,
          content: d.ocrText?.trim() || d.originalName, created_at: Math.floor(d.createdAt.getTime() / 1000),
        })));
        for (const d of batch) if (!d.isOcrProcessed) enqueueDocumentIndex(d.id, false);
      }
    }
  } catch (err) {
    logger.warn('Search reconciliation will retry', { error: (err as Error).message });
  } finally {
    reconciling = false;
  }
}
