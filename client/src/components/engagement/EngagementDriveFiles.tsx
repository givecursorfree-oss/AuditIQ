import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowsClockwise, SquaresFour as LayoutGrid, List, MagnifyingGlass } from '@phosphor-icons/react';
import mammoth from 'mammoth';
import api from '@/services/api';
import type { Document } from '@/types';
import DocumentLibraryTable from '@/components/documents/DocumentLibraryTable';
import DocumentPreviewModal from '@/components/documents/DocumentPreviewModal';
import {
  PREVIEWABLE_EXTS,
  getExt,
  getFileConfig,
  type DocumentPreviewState,
} from '@/components/documents/documentHelpers';
import { EmptyState, LoadingCenter } from '@/components/layout/StatePanels';
import { PanelCard } from '@/components/layout/PanelCard';
import { Button } from '@/components/ui/button';
import { appAlert } from '@/context/AppDialogContext';
import { formatApiError } from '@/lib/apiErrors';

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

const noop = () => {};

/** Google Drive files synced into this engagement (all linked folders / Shared Drives). */
export default function EngagementDriveFiles({
  engagementId,
  canSync,
}: {
  engagementId: string;
  canSync: boolean;
}) {
  const [docs, setDocs] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<DocumentPreviewState | null>(null);

  const fetchDocs = useCallback(
    async (q: string) => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get<Document[]>('/documents', {
          params: { engagementId, ...(q.trim() ? { q: q.trim() } : {}) },
        });
        setDocs(data.filter((d) => d.source === 'GOOGLE_DRIVE'));
      } catch (e) {
        setError(formatApiError(e));
      } finally {
        setLoading(false);
      }
    },
    [engagementId]
  );

  useEffect(() => {
    const t = setTimeout(() => void fetchDocs(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, fetchDocs]);

  const kindOptions = useMemo(
    () => [...new Set(docs.map((d) => getFileConfig(d.originalName).label))].sort(),
    [docs]
  );

  const visible = useMemo(() => {
    const list = kind ? docs.filter((d) => getFileConfig(d.originalName).label === kind) : [...docs];
    list.sort((a, b) => {
      if (sortBy === 'name') return a.originalName.localeCompare(b.originalName);
      if (sortBy === 'size') return b.size - a.size;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return list;
  }, [docs, kind, sortBy]);

  const download = async (id: string, name: string) => {
    try {
      const { data } = await api.get(`/documents/${id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      await appAlert({ title: 'Download failed', message: 'Failed to download document.' });
    }
  };

  const openPreview = async (doc: Document) => {
    const ext = getExt(doc.originalName);
    if (!PREVIEWABLE_EXTS.includes(ext)) {
      await download(doc.id, doc.originalName);
      return;
    }
    try {
      const { data } = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      if (ext === 'docx') {
        const result = await mammoth.convertToHtml({ arrayBuffer: await data.arrayBuffer() });
        setPreview({ url: '', name: doc.originalName, type: 'docx', htmlContent: result.value });
        return;
      }
      const url = URL.createObjectURL(new Blob([data], { type: MIME_BY_EXT[ext] || 'application/octet-stream' }));
      setPreview({ url, name: doc.originalName, type: ext === 'pdf' ? 'pdf' : 'image' });
    } catch {
      await appAlert({ title: 'Preview failed', message: 'Could not open this file.' });
    }
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const syncNow = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      await api.post(`/engagements/${engagementId}/drive-folders/sync`);
      setSyncMsg('Drive sync started. Refresh in a minute to see new files.');
    } catch (e) {
      setSyncMsg(formatApiError(e));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <PanelCard
      title="Drive files"
      action={
        canSync ? (
          <Button type="button" size="sm" variant="outline" disabled={syncing} onClick={() => void syncNow()} className="gap-1.5">
            <ArrowsClockwise size={14} className={syncing ? 'animate-spin' : ''} />
            Sync from Drive
          </Button>
        ) : undefined
      }
      bodyClassName="space-y-4"
    >
      {syncMsg && <p className="text-sm text-muted-foreground">{syncMsg}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files and content..."
            aria-label="Search Drive files and content"
            className="input-field pl-9 !rounded-full"
          />
        </div>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          aria-label="Filter by file type"
          className="input-field w-auto !rounded-full text-sm"
        >
          <option value="">All Types</option>
          {kindOptions.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'date' | 'size')}
          aria-label="Sort Drive files"
          className="input-field w-auto !rounded-full text-sm"
        >
          <option value="date">Recent</option>
          <option value="name">Name</option>
          <option value="size">Size</option>
        </select>
        <div className="flex items-center border border-border rounded-full overflow-hidden ml-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-2 transition-colors ${viewMode === 'grid' ? 'bg-surface-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            aria-label="Grid view"
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-2 transition-colors ${viewMode === 'list' ? 'bg-surface-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            aria-label="List view"
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {loading && docs.length === 0 ? (
        <LoadingCenter label="Loading Drive files…" />
      ) : visible.length === 0 ? (
        <EmptyState
          title={search || kind ? 'No matching files' : 'No Drive files synced yet'}
          illustration={search || kind ? 'person-search' : 'doc-list'}
          action={
            !search && !kind && canSync ? (
              <Button type="button" size="sm" variant="outline" disabled={syncing} onClick={() => void syncNow()}>
                Sync from Drive
              </Button>
            ) : undefined
          }
          className="py-16"
        />
      ) : (
        <DocumentLibraryTable
          documents={visible}
          viewMode={viewMode}
          highlights={{}}
          onPreview={(doc) => void openPreview(doc)}
          onDownload={(id, name) => void download(id, name)}
          onVersionHistory={noop}
          onToggleVisibility={noop}
          onDelete={noop}
          readOnly
        />
      )}

      <DocumentPreviewModal preview={preview} onClose={closePreview} />
    </PanelCard>
  );
}
