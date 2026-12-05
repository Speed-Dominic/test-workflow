import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileSearch,
  ScanText,
  Sparkles,
  X,
} from 'lucide-react';
import type { CaseDocument } from '../types';
import {
  findContradictionsBetweenDocs,
  runHindiEnglishOcr,
  suggestSupportingDocuments,
  type ContradictionFinding,
  type SupportingDocSuggestion,
} from '../services/geminiService';
import { getDocumentBlob } from '../storage/indexedDb';
import { renderPdfPagesToBase64Images } from '../services/pdfText';

export type GeminiToolTab = 'supporting' | 'contradictions' | 'ocr';

interface GeminiToolsModalProps {
  open: boolean;
  initialTab: GeminiToolTab;
  initialPassage?: string;
  initialSourceDocId?: string;
  initialCompareDocBId?: string;
  documents: CaseDocument[];
  apiKey: string;
  onClose: () => void;
  onOpenSettings: () => void;
  onJumpToSource: (docId: string, page: number) => void;
  onUpdateDocumentOcrText: (
    docId: string,
    pageUpdates: Record<number, string>
  ) => Promise<void>;
}

export const GeminiToolsModal: React.FC<GeminiToolsModalProps> = ({
  open,
  initialTab,
  initialPassage,
  initialSourceDocId,
  initialCompareDocBId,
  documents,
  apiKey,
  onClose,
  onOpenSettings,
  onJumpToSource,
  onUpdateDocumentOcrText,
}) => {
  const [tab, setTab] = useState<GeminiToolTab>(initialTab);
  const [passage, setPassage] = useState(initialPassage ?? '');
  const [sourceDocId, setSourceDocId] = useState(
    initialSourceDocId ?? documents[0]?.id ?? ''
  );
  const [docAId, setDocAId] = useState(
    initialSourceDocId ?? documents[0]?.id ?? ''
  );
  const [docBId, setDocBId] = useState(
    initialCompareDocBId ?? documents[1]?.id ?? documents[0]?.id ?? ''
  );
  const [ocrDocId, setOcrDocId] = useState(
    initialSourceDocId ?? documents[0]?.id ?? ''
  );
  const [ocrPageRange, setOcrPageRange] = useState('1-3');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SupportingDocSuggestion[]>([]);
  const [contradictions, setContradictions] = useState<ContradictionFinding[]>(
    []
  );
  const [ocrSummary, setOcrSummary] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    if (initialPassage !== undefined) setPassage(initialPassage);
    if (initialSourceDocId) {
      setSourceDocId(initialSourceDocId);
      setDocAId(initialSourceDocId);
      setOcrDocId(initialSourceDocId);
    }
    if (initialCompareDocBId) setDocBId(initialCompareDocBId);
    setError(null);
  }, [
    open,
    initialTab,
    initialPassage,
    initialSourceDocId,
    initialCompareDocBId,
  ]);

  if (!open) return null;

  const parsePageRange = (rangeStr: string, maxPages: number): number[] => {
    const out = new Set<number>();
    for (const part of rangeStr.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [a, b] = trimmed.split('-').map((n) => parseInt(n.trim(), 10));
        if (!Number.isNaN(a) && !Number.isNaN(b)) {
          for (
            let p = Math.max(1, a);
            p <= Math.min(maxPages, b);
            p += 1
          ) {
            out.add(p);
          }
        }
      } else {
        const p = parseInt(trimmed, 10);
        if (!Number.isNaN(p) && p >= 1 && p <= maxPages) out.add(p);
      }
    }
    return Array.from(out).sort((a, b) => a - b);
  };

  const handleRunSupporting = async () => {
    if (!passage.trim()) {
      setError('Enter or select a passage to match against other documents.');
      return;
    }
    const sourceDoc = documents.find((d) => d.id === sourceDocId);
    const others = documents.filter((d) => d.id !== sourceDocId);
    setLoading(true);
    setError(null);
    try {
      const res = await suggestSupportingDocuments(
        apiKey,
        passage,
        sourceDoc?.title ?? 'Selected Document',
        others.length > 0 ? others : documents
      );
      setSuggestions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunContradictions = async () => {
    const docA = documents.find((d) => d.id === docAId);
    const docB = documents.find((d) => d.id === docBId);
    if (!docA || !docB) {
      setError('Choose two documents to compare.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await findContradictionsBetweenDocs(apiKey, docA, docB);
      setContradictions(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunOcr = async () => {
    const doc = documents.find((d) => d.id === ocrDocId);
    if (!doc) {
      setError('Select a PDF document for OCR.');
      return;
    }
    const pages = parsePageRange(ocrPageRange, doc.pageCount || 1);
    if (pages.length === 0) {
      setError('Enter a valid page range (e.g. 1-3 or 1,2).');
      return;
    }
    setLoading(true);
    setError(null);
    setOcrSummary(null);
    try {
      const buf = await getDocumentBlob(doc.id);
      if (!buf) throw new Error('Document binary not found in IndexedDB.');
      const images = await renderPdfPagesToBase64Images(buf, pages);
      const ocrPages = await runHindiEnglishOcr(apiKey, images);
      const updates: Record<number, string> = {};
      for (const item of ocrPages) {
        updates[item.pageNumber] = item.text;
      }
      await onUpdateDocumentOcrText(doc.id, updates);
      setOcrSummary(
        `Extracted Hindi & English text for ${ocrPages.length} page(s) of "${doc.title}" and indexed them for Global Search.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Optional Gemini Case Analysis"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Optional Gemini Case Tools
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Gemini tools"
            onClick={onClose}
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Missing Key Notice */}
        {!apiKey.trim() && (
          <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
            <span>
              No Gemini API key configured. Enter your personal key in Settings (stored only in your browser) to run these optional tools.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="rounded bg-slate-900 px-3 py-1 font-medium text-white hover:bg-slate-800 dark:bg-amber-600 whitespace-nowrap cursor-pointer"
            >
              Open Settings
            </button>
          </div>
        )}

        {/* Tool Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-5 py-2 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setTab('supporting')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'supporting'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            Suggest Supporting Docs
          </button>
          <button
            type="button"
            onClick={() => setTab('contradictions')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'contradictions'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Find Contradictions
          </button>
          <button
            type="button"
            onClick={() => setTab('ocr')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'ocr'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <ScanText className="h-3.5 w-3.5" />
            Hindi & English OCR
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          {tab === 'supporting' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Source Document
                  </label>
                  <select
                    value={sourceDocId}
                    onChange={(e) => setSourceDocId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Selected Passage or Fact to Verify
                  </label>
                  <textarea
                    rows={3}
                    value={passage}
                    onChange={(e) => setPassage(e.target.value)}
                    placeholder="Paste or select text from a PDF to find supporting or contradicting pages across other documents..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={loading || !apiKey.trim()}
                onClick={handleRunSupporting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-600 cursor-pointer"
              >
                {loading ? 'Analyzing case documents...' : 'Suggest Supporting Documents'}
              </button>

              {suggestions.length > 0 && (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {suggestions.map((s, idx) => (
                    <div
                      key={`${s.documentId}_${s.pageNumber}_${idx}`}
                      className="flex items-start justify-between gap-3 p-3"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {s.documentTitle} · p. {s.pageNumber}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {s.relevanceSummary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToSource(s.documentId, s.pageNumber);
                          onClose();
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'contradictions' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Document A
                  </label>
                  <select
                    value={docAId}
                    onChange={(e) => setDocAId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Document B
                  </label>
                  <select
                    value={docBId}
                    onChange={(e) => setDocBId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={loading || !apiKey.trim()}
                onClick={handleRunContradictions}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-600 cursor-pointer"
              >
                {loading ? 'Comparing documents...' : 'Find Contradictions'}
              </button>

              {contradictions.length > 0 && (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {contradictions.map((c, idx) => (
                    <div key={idx} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {c.topic}
                        </span>
                        <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                          {c.severity} Mismatch
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>Doc A:</strong> {c.docAPoint}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>Doc B:</strong> {c.docBPoint}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'ocr' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Extracts Hindi (Devanagari Unicode) and English text from scanned PDF pages and saves it locally into the case search index.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Scanned PDF Document
                  </label>
                  <select
                    value={ocrDocId}
                    onChange={(e) => setOcrDocId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.pageCount} pages)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pages (e.g. 1-3)
                  </label>
                  <input
                    type="text"
                    value={ocrPageRange}
                    onChange={(e) => setOcrPageRange(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={loading || !apiKey.trim()}
                onClick={handleRunOcr}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-600 cursor-pointer"
              >
                {loading ? 'Running Hindi & English OCR...' : 'Run OCR & Index Text'}
              </button>

              {ocrSummary && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  {ocrSummary}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
