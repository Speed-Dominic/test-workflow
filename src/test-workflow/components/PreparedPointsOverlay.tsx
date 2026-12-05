import React, { useEffect, useRef } from 'react';
import {
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type { PreparedPointsRecord } from '../types';

interface PreparedPointsOverlayProps {
  open: boolean;
  record: PreparedPointsRecord;
  hotkeyLabel: string;
  onClose: () => void;
  onUpdate: (updated: PreparedPointsRecord) => Promise<void>;
}

export const PreparedPointsOverlay: React.FC<PreparedPointsOverlayProps> = ({
  open,
  record,
  hotkeyLabel,
  onClose,
  onUpdate,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = editorRef.current;
    if (el && el.innerHTML !== record.htmlContent) {
      el.innerHTML = record.htmlContent;
    }
  }, [open, record.caseId]);

  const scheduleSave = (html: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      onUpdate({
        ...record,
        htmlContent: html,
        updatedAt: Date.now(),
      });
    }, 260);
  };

  const exec = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    if (editorRef.current) {
      scheduleSave(editorRef.current.innerHTML);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Prepared Points Overlay"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-slate-300/80 bg-white/88 shadow-2xl backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/90"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Prepared Points for Court
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Press {hotkeyLabel}, Ctrl+Space, or Esc to hide
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded-md border border-slate-200 bg-white/80 dark:border-slate-700 dark:bg-slate-800/80">
            <button
              type="button"
              aria-label="Decrease font size"
              onClick={() =>
                onUpdate({
                  ...record,
                  fontSize: Math.max(14, record.fontSize - 2),
                  updatedAt: Date.now(),
                })
              }
              className="p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-tabular px-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              {record.fontSize}px
            </span>
            <button
              type="button"
              aria-label="Increase font size"
              onClick={() =>
                onUpdate({
                  ...record,
                  fontSize: Math.min(34, record.fontSize + 2),
                  updatedAt: Date.now(),
                })
              }
              className="p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Close Prepared Points overlay"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Quick Formatting Ribbon */}
      <div
        onMouseDown={(e) => e.preventDefault()}
        className="flex items-center gap-1 border-b border-slate-200/70 px-5 py-1.5 dark:border-slate-800"
      >
        <button
          type="button"
          aria-label="Heading"
          onClick={() => exec('formatBlock', 'H2')}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Bold"
          onClick={() => exec('bold')}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Italic"
          onClick={() => exec('italic')}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Bullet list"
          onClick={() => exec('insertUnorderedList')}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Numbered list"
          onClick={() => exec('insertOrderedList')}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable, Editable Reading Surface */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Prepared Points editor"
          style={{ fontSize: `${record.fontSize}px` }}
          onInput={(e) => scheduleSave(e.currentTarget.innerHTML)}
          onBlur={(e) =>
            onUpdate({
              ...record,
              htmlContent: e.currentTarget.innerHTML,
              updatedAt: Date.now(),
            })
          }
          className="legal-rich-editor min-h-full text-slate-900 dark:text-slate-100 empty:before:text-slate-400 empty:before:content-['Type_your_courtroom_arguments,_dates,_and_key_facts_here...']"
        />
      </div>
    </div>
  );
};
