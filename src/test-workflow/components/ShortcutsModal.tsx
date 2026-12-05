import React from 'react';
import { X } from 'lucide-react';
import type { PreparedPointsHotkey } from '../types';

interface ShortcutsModalProps {
  open: boolean;
  configuredHotkey: PreparedPointsHotkey;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  open,
  configuredHotkey,
  onClose,
}) => {
  if (!open) return null;

  const shortcuts = [
    {
      keys: `${configuredHotkey} or Ctrl + Space`,
      desc: 'Toggle Prepared Points overlay (Esc also closes)',
    },
    { keys: 'Ctrl + 1', desc: 'Switch to Notes Mode (3-pane workspace)' },
    { keys: 'Ctrl + 2', desc: 'Switch to Compare Mode (side-by-side PDFs)' },
    {
      keys: 'Ctrl + Shift + E',
      desc: 'Send selected PDF text to Typed Notes as a quoted excerpt',
    },
    {
      keys: 'Ctrl + K',
      desc: 'Global search across all PDFs, notes, chronology, and points',
    },
    { keys: 'Ctrl + G', desc: 'Jump to page number in active PDF viewer' },
    { keys: '?', desc: 'Open this keyboard shortcuts dialog' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            aria-label="Close shortcuts"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {shortcuts.map((row) => (
            <div
              key={row.keys}
              className="flex items-center justify-between gap-4 py-2.5 text-xs"
            >
              <span className="text-slate-700 dark:text-slate-300">
                {row.desc}
              </span>
              <kbd className="font-mono-tabular shrink-0 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {row.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
