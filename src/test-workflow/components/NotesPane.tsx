import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  ExternalLink,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { CaseNote, HighlightColor, NoteTag } from '../types';
import { NOTE_TAGS, filterNotes, formatSourceChip } from '../utils/logic';

interface NotesPaneProps {
  notes: CaseNote[];
  activeDocumentId: string | null;
  activeDocumentTitle: string | null;
  activePageNumber: number;
  highlightedNoteId?: string | null;
  onCreateNote: (initial?: Partial<CaseNote>) => Promise<void>;
  onUpdateNote: (note: CaseNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onJumpToSource: (documentId: string, pageNumber: number) => void;
}

const HIGHLIGHT_CLASSES: Record<HighlightColor, string> = {
  none: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
  yellow:
    'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-800/50',
  green:
    'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/50',
  blue: 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200/80 dark:border-sky-800/50',
  rose: 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200/80 dark:border-rose-800/50',
};

const HIGHLIGHT_SWATCH: Record<HighlightColor, string> = {
  none: 'bg-white border-slate-300 dark:bg-slate-800 dark:border-slate-600',
  yellow: 'bg-amber-300 border-amber-400',
  green: 'bg-emerald-300 border-emerald-400',
  blue: 'bg-sky-300 border-sky-400',
  rose: 'bg-rose-300 border-rose-400',
};

interface NoteEditorCardProps {
  note: CaseNote;
  isFocusedExternal: boolean;
  activeDocumentId: string | null;
  activeDocumentTitle: string | null;
  activePageNumber: number;
  onSave: (updated: CaseNote) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onJumpToSource: (docId: string, page: number) => void;
}

const NoteEditorCard: React.FC<NoteEditorCardProps> = ({
  note,
  isFocusedExternal,
  activeDocumentId,
  activeDocumentTitle,
  activePageNumber,
  onSave,
  onDelete,
  onJumpToSource,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focused, setFocused] = useState(false);

  // Sync initial or external HTML changes without breaking cursor during typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerHTML !== note.htmlContent) {
      el.innerHTML = note.htmlContent;
    }
  }, [note.id, note.htmlContent]);

  useEffect(() => {
    if (isFocusedExternal) {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isFocusedExternal]);

  const scheduleSave = (html: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      onSave({
        ...note,
        htmlContent: html,
        updatedAt: Date.now(),
      });
    }, 280);
  };

  const execFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (editorRef.current) {
      scheduleSave(editorRef.current.innerHTML);
    }
  };

  const toggleTag = (tag: NoteTag) => {
    const nextTags = note.tags.includes(tag)
      ? note.tags.filter((t) => t !== tag)
      : [...note.tags, tag];
    onSave({
      ...note,
      tags: nextTags,
      updatedAt: Date.now(),
    });
  };

  const sourceLabel = formatSourceChip(note.documentTitle, note.pageNumber);

  return (
    <article
      className={`rounded-lg border p-3.5 transition-colors ${
        HIGHLIGHT_CLASSES[note.highlightColor]
      } ${isFocusedExternal ? 'ring-2 ring-amber-500' : ''}`}
    >
      {/* Top Row: Source Link Chip + Highlight Swatches + Delete */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {sourceLabel && note.documentId ? (
            <button
              type="button"
              onClick={() =>
                onJumpToSource(note.documentId!, note.pageNumber || 1)
              }
              title="Jump viewer to this exact document and page"
              className="inline-flex items-center gap-1 rounded border border-slate-300/80 bg-white/90 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-slate-800 hover:border-amber-600 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-amber-400 cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              {sourceLabel}
            </button>
          ) : (
            activeDocumentId &&
            activeDocumentTitle && (
              <button
                type="button"
                onClick={() =>
                  onSave({
                    ...note,
                    documentId: activeDocumentId,
                    documentTitle: activeDocumentTitle,
                    pageNumber: activePageNumber,
                    updatedAt: Date.now(),
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 px-2 py-0.5 text-[11px] text-slate-500 hover:border-slate-400 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 cursor-pointer"
              >
                <Link2 className="h-3 w-3" />
                Link {activeDocumentTitle}, p. {activePageNumber}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(Object.keys(HIGHLIGHT_SWATCH) as HighlightColor[]).map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Highlight ${c}`}
              onClick={() =>
                onSave({ ...note, highlightColor: c, updatedAt: Date.now() })
              }
              className={`h-3.5 w-3.5 rounded-full border transition-transform cursor-pointer ${
                HIGHLIGHT_SWATCH[c]
              } ${
                note.highlightColor === c
                  ? 'scale-125 ring-1 ring-slate-700 dark:ring-white'
                  : 'opacity-70 hover:opacity-100'
              }`}
            />
          ))}
          <button
            type="button"
            aria-label="Delete note"
            onClick={() => onDelete(note.id)}
            className="ml-1 rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quoted PDF Excerpt if present */}
      {note.excerptText && (
        <blockquote className="mb-2.5 rounded-md bg-slate-900/5 px-3 py-2 text-xs italic leading-relaxed text-slate-700 dark:bg-white/5 dark:text-slate-300">
          “{note.excerptText}”
        </blockquote>
      )}

      {/* Keyboard-First Formatting Bar (visible on focus or always compactly accessible) */}
      {focused && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="mb-2 flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/80"
        >
          <button
            type="button"
            title="Heading 2"
            aria-label="Heading 2"
            onClick={() => execFormat('formatBlock', 'H2')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Heading 3"
            aria-label="Heading 3"
            onClick={() => execFormat('formatBlock', 'H3')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            onClick={() => execFormat('bold')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            onClick={() => execFormat('italic')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Bullet List"
            aria-label="Bullet list"
            onClick={() => execFormat('insertUnorderedList')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Numbered List"
            aria-label="Numbered list"
            onClick={() => execFormat('insertOrderedList')}
            className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Rich-Text Editable Area (full Unicode / Hindi Devanagari support) */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Note content"
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          onSave({
            ...note,
            htmlContent: e.currentTarget.innerHTML,
            updatedAt: Date.now(),
          });
        }}
        onInput={(e) => scheduleSave(e.currentTarget.innerHTML)}
        className="legal-rich-editor min-h-[54px] text-sm text-slate-900 dark:text-slate-100 empty:before:text-slate-400 empty:before:content-['Write_arguments,_facts,_or_Hindi_notes...']"
      />

      {/* Interactive Tag Toggles */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
        {NOTE_TAGS.map((tag) => {
          const active = note.tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-amber-600 dark:text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </article>
  );
};

export const NotesPane: React.FC<NotesPaneProps> = ({
  notes,
  activeDocumentId,
  activeDocumentTitle,
  activePageNumber,
  highlightedNoteId,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onJumpToSource,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState<NoteTag | 'All'>('All');

  const visibleNotes = filterNotes(notes, searchQuery, activeTag);

  return (
    <aside
      aria-label="Typed notes page"
      className="flex h-full flex-col bg-white dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
        <div>
          <h2 className="font-display text-xs font-semibold tracking-wide text-slate-800 dark:text-slate-200">
            Typed Notes Page
          </h2>
        </div>
        <button
          type="button"
          onClick={() =>
            onCreateNote({
              documentId: activeDocumentId ?? undefined,
              documentTitle: activeDocumentTitle ?? undefined,
              pageNumber: activeDocumentId ? activePageNumber : undefined,
            })
          }
          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New Note
        </button>
      </div>

      {/* Search & Tag Filter */}
      <div className="space-y-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes (English / हिन्दी)..."
            aria-label="Search notes"
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter notes by tag">
          {(['All', ...NOTE_TAGS] as const).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                activeTag === tag
                  ? 'bg-slate-900 text-white dark:bg-amber-600'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Notes List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {visibleNotes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {notes.length === 0
                ? 'No notes yet for this case'
                : 'No notes match your search or tag filter'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Select text in the PDF and press Ctrl+Shift+E to quote it directly, or click New Note.
            </p>
          </div>
        ) : (
          visibleNotes.map((note) => (
            <NoteEditorCard
              key={note.id}
              note={note}
              isFocusedExternal={highlightedNoteId === note.id}
              activeDocumentId={activeDocumentId}
              activeDocumentTitle={activeDocumentTitle}
              activePageNumber={activePageNumber}
              onSave={onUpdateNote}
              onDelete={onDeleteNote}
              onJumpToSource={onJumpToSource}
            />
          ))
        )}
      </div>

      <div className="border-t border-slate-200 px-3.5 py-1.5 text-[11px] text-slate-400 dark:border-slate-800">
        Autosaved locally · Select PDF text + Ctrl+Shift+E to quote
      </div>
    </aside>
  );
};
