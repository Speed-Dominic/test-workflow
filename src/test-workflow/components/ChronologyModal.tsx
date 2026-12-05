import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import type { CaseDocument, ChronologyEntry } from '../types';
import { formatSourceChip, sortChronologyEntries } from '../utils/logic';

interface ChronologyModalProps {
  open: boolean;
  entries: ChronologyEntry[];
  documents: CaseDocument[];
  onClose: () => void;
  onAddEntry: (entry: {
    dateText: string;
    eventText: string;
    documentId?: string;
    documentTitle?: string;
    pageNumber?: number;
  }) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onJumpToSource: (documentId: string, pageNumber: number) => void;
}

export const ChronologyModal: React.FC<ChronologyModalProps> = ({
  open,
  entries,
  documents,
  onClose,
  onAddEntry,
  onDeleteEntry,
  onJumpToSource,
}) => {
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [dateText, setDateText] = useState('');
  const [eventText, setEventText] = useState('');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [pageNumber, setPageNumber] = useState('1');
  const [error, setError] = useState('');

  const sorted = useMemo(
    () => sortChronologyEntries(entries, sortDir),
    [entries, sortDir]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateText.trim() || !eventText.trim()) {
      setError('Both date and event description are required.');
      return;
    }
    setError('');
    const doc = documents.find((d) => d.id === selectedDocId);
    const parsedPage = parseInt(pageNumber, 10);
    await onAddEntry({
      dateText: dateText.trim(),
      eventText: eventText.trim(),
      documentId: doc?.id,
      documentTitle: doc?.title,
      pageNumber: doc ? (Number.isNaN(parsedPage) ? 1 : parsedPage) : undefined,
    });
    setDateText('');
    setEventText('');
    setPageNumber('1');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chronology Helper"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Chronology of Dates & Events
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports DD.MM.YYYY, YYYY-MM-DD, or text dates. Click any source to jump directly to the PDF page.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sort: {sortDir === 'asc' ? 'Oldest First' : 'Newest First'}
            </button>
            <button
              type="button"
              aria-label="Close chronology"
              onClick={onClose}
              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Add Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="border-b border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              placeholder="Date (e.g. 14.02.2024)"
              aria-label="Chronology date"
              className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              placeholder="Event summary (English / हिन्दी)..."
              aria-label="Chronology event"
              className="sm:col-span-5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              aria-label="Source document"
              className="sm:col-span-3 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">No document link</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <div className="sm:col-span-2 flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                value={pageNumber}
                onChange={(e) => setPageNumber(e.target.value)}
                disabled={!selectedDocId}
                aria-label="Source page number"
                placeholder="Pg"
                className="w-14 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 disabled:opacity-40 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>
          {error && (
            <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </form>

        {/* Chronology Table */}
        <div className="flex-1 overflow-y-auto">
          {sorted.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No chronology entries yet. Add dates and link them to annexures above.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="w-32 px-5 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Event</th>
                  <th className="w-56 px-4 py-2.5 font-medium">Source</th>
                  <th className="w-12 px-4 py-2.5 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sorted.map((entry) => {
                  const chip = formatSourceChip(
                    entry.documentTitle,
                    entry.pageNumber
                  );
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="font-mono-tabular whitespace-nowrap px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {entry.dateText}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {entry.eventText}
                      </td>
                      <td className="px-4 py-3">
                        {chip && entry.documentId ? (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToSource(
                                entry.documentId!,
                                entry.pageNumber || 1
                              );
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-slate-700 hover:border-amber-600 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            <ExternalLink className="h-3 w-3" />
                            {chip}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Delete chronology entry ${entry.dateText}`}
                          onClick={() => onDeleteEntry(entry.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
