import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Document, Page } from 'react-pdf';
import {
  ChevronDown,
  ChevronUp,
  Quote,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CaseDocument } from '../types';
import { getDocumentBlob } from '../storage/indexedDb';

export interface ExcerptPayload {
  text: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number;
}

interface PdfViewerPaneProps {
  paneId: string;
  document: CaseDocument | null;
  allDocuments?: CaseDocument[];
  onSelectDocumentId?: (docId: string) => void;
  jumpToPage?: { page: number; nonce: number } | null;
  focusPageInputNonce?: number;
  onActivePageChange?: (page: number) => void;
  onSendExcerpt?: (payload: ExcerptPayload) => void;
  onSuggestSupporting?: (payload: ExcerptPayload) => void;
  hasGeminiKey?: boolean;
  syncScrollRatio?: number | null;
  onScrollRatioChange?: (ratio: number) => void;
  compactHeader?: boolean;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const PdfViewerPane: React.FC<PdfViewerPaneProps> = ({
  paneId,
  document: docMeta,
  allDocuments,
  onSelectDocumentId,
  jumpToPage,
  focusPageInputNonce,
  onActivePageChange,
  onSendExcerpt,
  onSuggestSupporting,
  hasGeminiKey = false,
  syncScrollRatio,
  onScrollRatioChange,
  compactHeader = false,
}) => {
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState<number>(docMeta?.pageCount ?? 1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [scale, setScale] = useState<number>(1.05);
  const [containerWidth, setContainerWidth] = useState<number>(640);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const [selectedPassage, setSelectedPassage] = useState<ExcerptPayload | null>(
    null
  );

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const suppressingScrollSyncRef = useRef(false);

  // Track container width for crisp Fit Width / responsive scaling
  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF binary from IndexedDB when docMeta.id changes
  useEffect(() => {
    let cancelled = false;
    setSelectedPassage(null);
    setBlobError(null);

    if (!docMeta) {
      setPdfBytes(null);
      return;
    }

    setLoadingBlob(true);
    getDocumentBlob(docMeta.id)
      .then((buf) => {
        if (cancelled) return;
        if (!buf) {
          setBlobError('PDF file data not found in local IndexedDB.');
          setPdfBytes(null);
        } else {
          setPdfBytes(new Uint8Array(buf));
          setNumPages(docMeta.pageCount || 1);
          setCurrentPage(1);
          setPageInput('1');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setBlobError(
          err instanceof Error ? err.message : 'Unable to load PDF.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingBlob(false);
      });

    return () => {
      cancelled = true;
    };
  }, [docMeta?.id]);

  // Memoize file object so react-pdf never re-parses when scale/state updates
  const fileProp = useMemo(() => {
    if (!pdfBytes) return null;
    return { data: pdfBytes };
  }, [pdfBytes]);

  const scrollToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(targetPage, numPages || 1));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      onActivePageChange?.(clamped);
      const node = pageRefs.current.get(clamped);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [numPages, onActivePageChange]
  );

  // External page jump trigger (from note link chip, global search, or chronology)
  useEffect(() => {
    if (!jumpToPage || !docMeta) return;
    const timer = setTimeout(() => {
      scrollToPage(jumpToPage.page);
    }, 120);
    return () => clearTimeout(timer);
  }, [jumpToPage?.nonce, jumpToPage?.page, docMeta?.id, scrollToPage]);

  // Ctrl+G focus page jump input
  useEffect(() => {
    if (focusPageInputNonce && focusPageInputNonce > 0) {
      pageInputRef.current?.focus();
      pageInputRef.current?.select();
    }
  }, [focusPageInputNonce]);

  // Apply external synchronized scroll ratio in Compare Mode
  useEffect(() => {
    if (syncScrollRatio === null || syncScrollRatio === undefined) return;
    const el = scrollBoxRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) return;
    suppressingScrollSyncRef.current = true;
    el.scrollTop = syncScrollRatio * maxScroll;
    const t = setTimeout(() => {
      suppressingScrollSyncRef.current = false;
    }, 60);
    return () => clearTimeout(t);
  }, [syncScrollRatio]);

  // Track visible page & emit scroll ratio
  const handleScroll = useCallback(() => {
    const el = scrollBoxRef.current;
    if (!el) return;

    if (!suppressingScrollSyncRef.current && onScrollRatioChange) {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 0) {
        onScrollRatioChange(el.scrollTop / maxScroll);
      }
    }

    const containerTop = el.getBoundingClientRect().top;
    let bestPage = 1;
    let bestDist = Infinity;
    pageRefs.current.forEach((node, pNum) => {
      const rect = node.getBoundingClientRect();
      const dist = Math.abs(rect.top - containerTop - 24);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = pNum;
      }
    });
    if (bestPage !== currentPage) {
      setCurrentPage(bestPage);
      setPageInput(String(bestPage));
      onActivePageChange?.(bestPage);
    }
  }, [currentPage, onActivePageChange, onScrollRatioChange]);

  // Compute matching pages in extracted text for quick Prev/Next jump
  const matchingPages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q || !docMeta) return [];
    const hits: number[] = [];
    for (let p = 1; p <= numPages; p += 1) {
      const txt = (docMeta.extractedTextByPage?.[p] ?? '').toLowerCase();
      if (txt.includes(q)) hits.push(p);
    }
    return hits;
  }, [searchTerm, docMeta, numPages]);

  useEffect(() => {
    if (matchingPages.length > 0) {
      setActiveMatchIdx(0);
      scrollToPage(matchingPages[0]);
    }
  }, [searchTerm]);

  const jumpMatch = (dir: 1 | -1) => {
    if (matchingPages.length === 0) return;
    const nextIdx =
      (activeMatchIdx + dir + matchingPages.length) % matchingPages.length;
    setActiveMatchIdx(nextIdx);
    scrollToPage(matchingPages[nextIdx]);
  };

  // Detect text selection inside this PDF pane
  const captureSelection = useCallback(() => {
    if (!docMeta || !scrollBoxRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectedPassage(null);
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!text) {
      setSelectedPassage(null);
      return;
    }
    const anchorNode = sel.anchorNode;
    if (!anchorNode || !scrollBoxRef.current.contains(anchorNode)) {
      return;
    }
    let pageNum = currentPage;
    let cursor: Node | null = anchorNode;
    while (cursor && cursor !== scrollBoxRef.current) {
      if (
        cursor instanceof HTMLElement &&
        cursor.dataset.pageNumber
      ) {
        pageNum = Number(cursor.dataset.pageNumber) || currentPage;
        break;
      }
      cursor = cursor.parentNode;
    }
    setSelectedPassage({
      text,
      documentId: docMeta.id,
      documentTitle: docMeta.title,
      pageNumber: pageNum,
    });
  }, [docMeta, currentPage]);

  // Listen for Ctrl+Shift+E when user has selected text in this pane
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'e'
      ) {
        if (selectedPassage && onSendExcerpt) {
          e.preventDefault();
          onSendExcerpt(selectedPassage);
          window.getSelection()?.removeAllRanges();
          setSelectedPassage(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPassage, onSendExcerpt]);

  const customTextRenderer = useCallback(
    (textItem: { str: string }) => {
      const q = searchTerm.trim();
      if (!q) return textItem.str;
      const re = new RegExp(`(${escapeRegExp(q)})`, 'gi');
      return textItem.str.replace(
        re,
        '<mark class="pdf-search-match">$1</mark>'
      );
    },
    [searchTerm]
  );

  const pageWidth = Math.max(280, Math.min(containerWidth - 40, 860) * scale);

  return (
    <section
      aria-label={`PDF Viewer ${paneId}`}
      className="flex h-full flex-col bg-slate-100/80 dark:bg-slate-950"
    >
      {/* Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        {/* Document Selector or Title */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {allDocuments && onSelectDocumentId ? (
            <select
              aria-label={`Choose document for ${paneId}`}
              value={docMeta?.id ?? ''}
              onChange={(e) => onSelectDocumentId(e.target.value)}
              className="max-w-xs truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="" disabled>
                Select document...
              </option>
              {allDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.pageCount}p)
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
              {docMeta ? docMeta.title : 'No Document Selected'}
            </span>
          )}
        </div>

        {/* Page Jump + Zoom + Search */}
        {docMeta && (
          <div className="flex items-center gap-1.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(pageInput, 10);
                if (!Number.isNaN(parsed)) scrollToPage(parsed);
              }}
              className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300"
            >
              <span className="hidden sm:inline text-[11px] text-slate-400">
                Page
              </span>
              <input
                ref={pageInputRef}
                type="text"
                inputMode="numeric"
                aria-label={`Page number in ${docMeta.title}`}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed) && parsed !== currentPage) {
                    scrollToPage(parsed);
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                className="font-mono-tabular w-10 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <span className="font-mono-tabular text-[11px] text-slate-400">
                / {numPages}
              </span>
            </form>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              aria-label="Zoom out"
              onClick={() =>
                setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))
              }
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setScale(1.0)}
              className="font-mono-tabular rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() =>
                setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))
              }
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              aria-label="Search inside document"
              onClick={() => setSearchOpen((v) => !v)}
              className={`ml-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-slate-900 text-white dark:bg-amber-600'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              {!compactHeader && <span>Find</span>}
            </button>
          </div>
        )}
      </div>

      {/* In-Document Search Bar */}
      {searchOpen && docMeta && (
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900/80">
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Find text in this PDF (English / हिन्दी)..."
            autoFocus
            aria-label="Find in PDF"
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
            {searchTerm.trim()
              ? matchingPages.length > 0
                ? `${activeMatchIdx + 1}/${matchingPages.length} pages`
                : '0 matches'
              : ''}
          </span>
          <button
            type="button"
            aria-label="Previous match"
            onClick={() => jumpMatch(-1)}
            disabled={matchingPages.length === 0}
            className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Next match"
            onClick={() => jumpMatch(1)}
            disabled={matchingPages.length === 0}
            className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selection Excerpt Floating Action Bar */}
      {selectedPassage && onSendExcerpt && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300/70 bg-amber-50 px-3 py-1.5 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100">
          <span className="truncate max-w-md">
            Selected p. {selectedPassage.pageNumber}: “{selectedPassage.text}”
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {hasGeminiKey && onSuggestSupporting && (
              <button
                type="button"
                onClick={() => onSuggestSupporting(selectedPassage)}
                className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 shadow-xs hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-amber-600" />
                Suggest Supporting Docs
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onSendExcerpt(selectedPassage);
                window.getSelection()?.removeAllRanges();
                setSelectedPassage(null);
              }}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
            >
              <Quote className="h-3 w-3" />
              Send to Notes (Ctrl+Shift+E)
            </button>
          </div>
        </div>
      )}

      {/* PDF Canvas Scroll Container */}
      <div
        ref={scrollBoxRef}
        onScroll={handleScroll}
        onMouseUp={captureSelection}
        onKeyUp={captureSelection}
        data-testid={`pdf-scroll-${paneId}`}
        className="flex-1 overflow-y-auto px-4 py-5"
      >
        {!docMeta ? (
          <div className="flex h-full items-center justify-center text-center">
            <div className="max-w-sm rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <p className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
                Select a document to view
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose any petition, annexure, order, or judgment from the case file tree, or upload a PDF into any section.
              </p>
            </div>
          </div>
        ) : loadingBlob ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            Opening PDF from local storage...
          </div>
        ) : blobError ? (
          <div className="mx-auto max-w-md rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
            {blobError}
          </div>
        ) : (
          fileProp && (
            <Document
              file={fileProp}
              onLoadSuccess={({ numPages: n }) => {
                setNumPages(n);
              }}
              loading={
                <div className="py-12 text-center text-xs text-slate-500">
                  Rendering PDF pages...
                </div>
              }
              error={
                <div className="mx-auto max-w-md rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                  Failed to render this PDF file.
                </div>
              }
              className="space-y-4"
            >
              {Array.from({ length: numPages }, (_, idx) => {
                const pageNum = idx + 1;
                return (
                  <div
                    key={`${docMeta.id}_p_${pageNum}`}
                    data-page-number={pageNum}
                    ref={(el) => {
                      if (el) pageRefs.current.set(pageNum, el);
                      else pageRefs.current.delete(pageNum);
                    }}
                    className="mx-auto w-fit overflow-hidden rounded border border-slate-200 bg-white shadow-sm dark:border-slate-800"
                  >
                    <Page
                      pageNumber={pageNum}
                      width={Math.round(pageWidth)}
                      renderTextLayer
                      renderAnnotationLayer
                      customTextRenderer={
                        searchTerm.trim() ? customTextRenderer : undefined
                      }
                    />
                  </div>
                );
              })}
            </Document>
          )
        )}
      </div>
    </section>
  );
};
