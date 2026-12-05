import React, { useRef, useState } from 'react';
import { Eye, Link2, Link2Off, Minimize2, Sparkles } from 'lucide-react';
import type { CaseDocument } from '../types';
import { PdfViewerPane, type ExcerptPayload } from './PdfViewerPane';
import { VerticalSplitHandle } from './ResizableSplit';

interface CompareModeViewProps {
  documents: CaseDocument[];
  leftDocId: string | null;
  rightDocId: string | null;
  onChangeLeftDoc: (docId: string) => void;
  onChangeRightDoc: (docId: string) => void;
  leftSplitPct: number;
  onChangeLeftSplitPct: (pct: number) => void;
  leftJump?: { page: number; nonce: number } | null;
  rightJump?: { page: number; nonce: number } | null;
  focusPageInputNonce?: number;
  courtroomMode: boolean;
  onExitCourtroomMode: () => void;
  onTogglePreparedPoints: () => void;
  preparedPointsHotkeyLabel: string;
  onSendExcerpt: (payload: ExcerptPayload) => void;
  hasGeminiKey: boolean;
  onOpenFindContradictions: (docAId?: string, docBId?: string) => void;
}

export const CompareModeView: React.FC<CompareModeViewProps> = ({
  documents,
  leftDocId,
  rightDocId,
  onChangeLeftDoc,
  onChangeRightDoc,
  leftSplitPct,
  onChangeLeftSplitPct,
  leftJump,
  rightJump,
  focusPageInputNonce,
  courtroomMode,
  onExitCourtroomMode,
  onTogglePreparedPoints,
  preparedPointsHotkeyLabel,
  onSendExcerpt,
  hasGeminiKey,
  onOpenFindContradictions,
}) => {
  const [syncScroll, setSyncScroll] = useState(false);
  const [leftRatioFromRight, setLeftRatioFromRight] = useState<number | null>(
    null
  );
  const [rightRatioFromLeft, setRightRatioFromLeft] = useState<number | null>(
    null
  );

  const containerRef = useRef<HTMLDivElement>(null);

  const leftDoc = documents.find((d) => d.id === leftDocId) ?? null;
  const rightDoc = documents.find((d) => d.id === rightDocId) ?? null;

  const handleDragDelta = (deltaPx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const width = el.getBoundingClientRect().width;
    if (width <= 0) return;
    const deltaPct = (deltaPx / width) * 100;
    const next = Math.max(25, Math.min(75, leftSplitPct + deltaPct));
    onChangeLeftSplitPct(next);
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Compact Compare Sub-Toolbar (hidden in Courtroom Mode) */}
      {!courtroomMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-display font-semibold text-slate-800 dark:text-slate-200">
              Side-by-Side Compare
            </span>
            <span className="hidden sm:inline text-slate-400">
              Scroll and search independently, or enable Sync Scroll
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasGeminiKey && leftDoc && rightDoc && (
              <button
                type="button"
                onClick={() => onOpenFindContradictions(leftDoc.id, rightDoc.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Find Contradictions
              </button>
            )}

            <button
              type="button"
              aria-pressed={syncScroll}
              onClick={() => setSyncScroll((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                syncScroll
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-600 dark:bg-amber-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {syncScroll ? (
                <Link2 className="h-3.5 w-3.5" />
              ) : (
                <Link2Off className="h-3.5 w-3.5" />
              )}
              Sync Scroll: {syncScroll ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      )}

      {/* Minimal Floating Bar in Courtroom Mode */}
      {courtroomMode && (
        <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-300/80 bg-white/90 px-3 py-1.5 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={onTogglePreparedPoints}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            Prepared Points ({preparedPointsHotkeyLabel})
          </button>
          <button
            type="button"
            onClick={() => setSyncScroll((v) => !v)}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            Sync: {syncScroll ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={onExitCourtroomMode}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit Courtroom Mode
          </button>
        </div>
      )}

      {/* Two Resizable PDF Panes */}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        <div
          style={{ width: `${leftSplitPct}%` }}
          className="h-full min-w-0 overflow-hidden"
        >
          <PdfViewerPane
            paneId="compare-left"
            document={leftDoc}
            allDocuments={documents}
            onSelectDocumentId={onChangeLeftDoc}
            jumpToPage={leftJump}
            focusPageInputNonce={focusPageInputNonce}
            onSendExcerpt={onSendExcerpt}
            syncScrollRatio={syncScroll ? leftRatioFromRight : null}
            onScrollRatioChange={
              syncScroll ? (r) => setRightRatioFromLeft(r) : undefined
            }
            compactHeader
          />
        </div>

        <VerticalSplitHandle
          onDragDelta={handleDragDelta}
          ariaLabel="Resize left and right comparison panes"
        />

        <div
          style={{ width: `${100 - leftSplitPct}%` }}
          className="h-full min-w-0 overflow-hidden"
        >
          <PdfViewerPane
            paneId="compare-right"
            document={rightDoc}
            allDocuments={documents}
            onSelectDocumentId={onChangeRightDoc}
            jumpToPage={rightJump}
            onSendExcerpt={onSendExcerpt}
            syncScrollRatio={syncScroll ? rightRatioFromLeft : null}
            onScrollRatioChange={
              syncScroll ? (r) => setLeftRatioFromRight(r) : undefined
            }
            compactHeader
          />
        </div>
      </div>
    </div>
  );
};
