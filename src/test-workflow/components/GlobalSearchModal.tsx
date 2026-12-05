import React, { useMemo, useState } from 'react';
import { FileText, Search, StickyNote, X } from 'lucide-react';
import type {
  CaseDocument,
  CaseNote,
  ChronologyEntry,
  GlobalSearchHit,
  PreparedPointsRecord,
} from '../types';
import { runGlobalSearch } from '../utils/logic';

interface GlobalSearchModalProps {
  open: boolean;
  documents: CaseDocument[];
  notes: CaseNote[];
  preparedPoints: PreparedPointsRecord;
  chronology: ChronologyEntry[];
  onClose: () => void;
  onSelectHit: (hit: GlobalSearchHit) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  documents,
  notes,
  preparedPoints,
  chronology,
  onClose,
  onSelectHit,
}) => {
  const [query, setQuery] = useState('');

  const groups = useMemo(
    () =>
      runGlobalSearch({
        query,
        documents,
        notes,
        preparedPoints,
        chronology,
      }),
    [query, documents, notes, preparedPoints, chronology]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Case Search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-16"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all PDFs, notes, chronology, and prepared points (English / हिन्दी)..."
            autoFocus
            aria-label="Global search query"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            aria-label="Close global search"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {!query.trim() ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Type a keyword, date, section number, or Devanagari phrase to search across the entire case file.
            </p>
          ) : groups.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matches found for “{query}”.
            </p>
          ) : (
            groups.map((group) => (
              <div key={group.groupId} className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {group.kind === 'pdf' ? (
                    <FileText className="h-3.5 w-3.5 text-amber-600" />
                  ) : (
                    <StickyNote className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  <span>{group.groupTitle}</span>
                  <span className="font-mono-tabular text-[11px] font-normal text-slate-400">
                    ({group.hits.length})
                  </span>
                </div>

                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {group.hits.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        onSelectHit(hit);
                        onClose();
                      }}
                      className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <span className="font-mono-tabular mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {hit.matchLabel}
                      </span>
                      <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {hit.snippet}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
