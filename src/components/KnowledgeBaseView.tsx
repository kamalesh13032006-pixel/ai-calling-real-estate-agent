import { useRef, useState } from 'react';
import { FileText, RefreshCw, Search, Trash2, UploadCloud } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { RagDocument, RetrievedChunk } from '../types';

interface KnowledgeBaseViewProps {
  documents: RagDocument[];
  chunkCount: number;
  embeddingEngine: 'gemini-embedding-2' | 'lexical-hybrid';
  onRefresh: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function KnowledgeBaseView({
  documents,
  chunkCount,
  embeddingEngine,
  onRefresh,
}: KnowledgeBaseViewProps) {
  const [uploading, setUploading] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<RetrievedChunk[]>([]);
  const [testAnswer, setTestAnswer] = useState('');
  const [lastEngine, setLastEngine] = useState<string>(embeddingEngine);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'txt', 'pdf'].includes(ext)) {
      setError('Unsupported format. Please upload a PDF, CSV, or TXT file.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      if (ext === 'pdf') {
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64 = String(reader.result || '').split(',')[1] || '';
            const res = await apiFetch('/api/rag/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                filename: file.name,
                file_type: 'pdf',
                base64_data: base64,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'PDF indexing failed.');
            setStatusMsg(
              `Indexed "${file.name}" into ${data.chunks_created} chunks${data.embedded_with_gemini ? ' with vector embeddings' : ''}.`
            );
            await onRefresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'PDF upload failed.');
          } finally {
            setUploading(false);
          }
        };
        reader.readAsDataURL(file);
      } else {
        const text = await file.text();
        const res = await apiFetch('/api/rag/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            file_type: ext,
            content: text,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed.');
        setStatusMsg(
          `Indexed "${file.name}" into ${data.chunks_created} chunks${data.embedded_with_gemini ? ' with vector embeddings' : ''}.`
        );
        await onRefresh();
        setUploading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload document.');
      setUploading(false);
    } finally {
      e.target.value = '';
    }
  }

  async function handleDelete(id: string) {
    setError('');
    try {
      const res = await apiFetch(`/api/rag/documents/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not remove document.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  async function handleReindex() {
    setReindexing(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiFetch('/api/rag/reindex', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Re-index failed.');
      setStatusMsg(`Re-indexed ${data.chunk_count} chunks using ${data.engine === 'gemini-embedding-2' ? 'vector embeddings' : 'hybrid retrieval'}.`);
      setLastEngine(data.engine);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-index error.');
    } finally {
      setReindexing(false);
    }
  }

  async function handleTestQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setTesting(true);
    setError('');
    setTestAnswer('');
    try {
      const res = await apiFetch('/api/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, generate_answer: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Query failed.');
      setTestResults(data.results || []);
      setTestAnswer(data.answer || '');
      setLastEngine(data.engine || embeddingEngine);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RAG query failed.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#0D1F23]">
            RAG Knowledge Base
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Upload property brochures, CSV catalogs, or policy documents. The voice agent strictly grounds every answer in these indexed chunks.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={reindexing}
            onClick={handleReindex}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DAD6CC] bg-white px-3.5 py-2 text-sm font-medium text-[#0D1F23] hover:bg-[#FAF9F6] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${reindexing ? 'animate-spin' : ''}`} />
            {reindexing ? 'Re-indexing...' : 'Re-index'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.csv,.txt"
            onChange={(e) => void handleFileSelect(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D645D] disabled:opacity-60 whitespace-nowrap"
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? 'Extracting & Indexing...' : 'Upload PDF / CSV / TXT'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* RAG Pipeline Overview Strip */}
      <div className="acma-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE7E0] overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-slate-500">Indexed Documents</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-[#0D1F23] tabular-nums">{documents.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Searchable Chunks</p>
          <p className="mt-1.5 font-mono text-2xl font-medium text-[#0D1F23] tabular-nums">{chunkCount}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Retrieval Mode</p>
          <p className="mt-1.5 text-sm font-semibold text-[#0D1F23]">
            {lastEngine === 'gemini-embedding-2' ? 'Vector + Hybrid' : 'Lexical Hybrid'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Accepted Formats</p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-[#0D1F23]">PDF · CSV · TXT</p>
        </div>
      </div>

      {/* Interactive RAG Query Tester */}
      <div className="acma-card p-6 sm:p-7 space-y-4">
        <div>
          <h2 className="font-display text-lg font-medium text-[#0D1F23]">Test Knowledge Retrieval</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify what chunks and grounded answer the AI agent produces for any customer question.
          </p>
        </div>
        <form onSubmit={handleTestQuery} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Which 2BHK flats near OMR or Velachery have covered parking under 65 lakhs?"
              className="w-full rounded-lg border border-[#D8D4CA] pl-9 pr-3 py-2.5 text-sm focus:border-teal-700 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={testing || !query.trim()}
            className="rounded-lg bg-[#0D1F23] px-5 py-2.5 text-sm font-medium text-[#FAF8F4] hover:bg-[#163137] disabled:opacity-50 whitespace-nowrap"
          >
            {testing ? 'Searching...' : 'Run Query'}
          </button>
        </form>

        {testAnswer && (
          <div className="rounded-md border border-teal-200 bg-teal-50/50 p-4">
            <p className="text-xs font-semibold text-teal-800 mb-1">Grounded Answer</p>
            <p className="text-sm leading-relaxed text-slate-800">{testAnswer}</p>
          </div>
        )}

        {testResults.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2">
            {testResults.map((chunk) => (
              <div key={chunk.id} className="py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-900">{chunk.document_name}</span>
                  <span className="font-mono text-teal-700 tabular-nums">
                    {Math.round(chunk.score * 100)}% relevance · {chunk.match_mode}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                  {chunk.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Documents Table */}
      <div className="acma-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE7E0]">
          <h2 className="font-display text-lg font-medium text-[#0D1F23]">Indexed Documents</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7E0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Document</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Chunks</th>
                <th className="px-4 py-3 text-right">Size</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50">
                  <td className="px-6 py-3.5 max-w-md">
                    <div className="flex items-start gap-2.5">
                      <FileText className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{doc.filename}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{doc.preview}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600 uppercase">{doc.file_type}</td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {doc.chunk_count}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {formatBytes(doc.size_bytes)}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                    {new Date(doc.uploaded_at).toLocaleDateString('en-IN')}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    {doc.id === 'doc_inventory' ? (
                      <span className="text-xs text-slate-400">Auto-synced</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDelete(doc.id)}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
