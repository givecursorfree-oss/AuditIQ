import { describe, expect, it, vi } from 'vitest';
import { reconcileDocumentIndex } from '../documentIndexer.js';
import { createMissingDocuments, deleteDocument } from '../typesense.js';

vi.mock('../tika.js', () => ({ extractTextFromFile: vi.fn() }));
vi.mock('../typesense.js', () => ({
  ensureCollection: async () => ({ ready: true }),
  indexedIds: async () => new Set(['kept', 'deleted', 'concurrent']),
  createMissingDocuments: vi.fn(), deleteDocument: vi.fn(), upsertDocument: vi.fn(),
}));
vi.mock('../prisma.js', () => ({
  default: {
    firm: { findMany: async () => [{ id: 'firm' }] },
    document: {
      findMany: async ({ where }: { where: { id?: unknown } }) => where.id
        ? [{ id: 'new', originalName: 'example.pdf', createdAt: new Date(), isOcrProcessed: true }]
        : ['kept', 'new'].map(id => ({ id, storagePath: process.cwd(), isOcrProcessed: true })),
      findFirst: async ({ where }: { where: { id: string } }) =>
        where.id === 'concurrent' ? { storagePath: process.cwd() } : null,
    },
  },
}));

describe('document reconciliation', () => {
  it('removes confirmed deletions, preserves concurrent uploads and imports missing names', async () => {
    await reconcileDocumentIndex();
    expect(deleteDocument).toHaveBeenCalledTimes(1);
    expect(deleteDocument).toHaveBeenCalledWith('firm', 'deleted');
    expect(createMissingDocuments).toHaveBeenCalledWith('firm', [
      expect.objectContaining({ id: 'new', content: 'example.pdf', firm_id: 'firm' }),
    ]);
  });
});
