import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  FolderPlus,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaseDocument, CaseSection } from '../types';

interface CaseTreePaneProps {
  sections: CaseSection[];
  documents: CaseDocument[];
  activeDocumentId: string | null;
  uploadingSectionId: string | null;
  onSelectDocument: (docId: string) => void;
  onAddSection: (name: string) => Promise<void>;
  onUploadPdfs: (sectionId: string, files: FileList) => Promise<void>;
  onReorderDocs: (
    draggedDocId: string,
    targetSectionId: string,
    targetDocId?: string
  ) => Promise<void>;
  onReorderSecs: (
    draggedSectionId: string,
    targetSectionId: string
  ) => Promise<void>;
  onRenameDocument: (docId: string, title: string) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
}

export const CaseTreePane: React.FC<CaseTreePaneProps> = ({
  sections,
  documents,
  activeDocumentId,
  uploadingSectionId,
  onSelectDocument,
  onAddSection,
  onUploadPdfs,
  onReorderDocs,
  onReorderSecs,
  onRenameDocument,
  onDeleteDocument,
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editingDocTitle, setEditingDocTitle] = useState('');

  const [dragState, setDragState] = useState<{
    kind: 'doc' | 'section';
    id: string;
  } | null>(null);
  const [dropSectionId, setDropSectionId] = useState<string | null>(null);

  const uploadTargetSectionRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sortedSections = [...sections].sort((a, b) => a.order - b.order);

  const toggleCollapse = (secId: string) => {
    setCollapsedIds((prev) => ({ ...prev, [secId]: !prev[secId] }));
  };

  const triggerUploadForSection = (sectionId: string) => {
    uploadTargetSectionRef.current = sectionId;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    const secId = uploadTargetSectionRef.current;
    if (files && files.length > 0 && secId) {
      await onUploadPdfs(secId, files);
    }
    e.target.value = '';
  };

  const handleAddSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionName.trim()) return;
    await onAddSection(newSectionName.trim());
    setNewSectionName('');
    setAddingSection(false);
  };

  return (
    <aside
      aria-label="Case file tree"
      className="flex h-full flex-col bg-slate-50/70 dark:bg-slate-900/60"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <span className="font-display text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300">
          Case File Tree
        </span>
        <button
          type="button"
          onClick={() => setAddingSection((v) => !v)}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          Add Section
        </button>
      </div>

      {addingSection && (
        <form
          onSubmit={handleAddSectionSubmit}
          className="flex items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <input
            type="text"
            value={newSectionName}
            onChange={(e) => setNewSectionName(e.target.value)}
            placeholder="Section name..."
            autoFocus
            aria-label="New section name"
            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="submit"
            className="rounded bg-slate-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-amber-600 cursor-pointer"
          >
            Add
          </button>
        </form>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {sortedSections.map((sec) => {
          const isCollapsed = !!collapsedIds[sec.id];
          const secDocs = documents
            .filter((d) => d.sectionId === sec.id)
            .sort((a, b) => a.order - b.order);
          const isDropTarget = dropSectionId === sec.id;

          return (
            <div
              key={sec.id}
              draggable
              onDragStart={(e) => {
                e.stopPropagation();
                setDragState({ kind: 'section', id: sec.id });
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDropSectionId(sec.id);
              }}
              onDragLeave={() => {
                if (dropSectionId === sec.id) setDropSectionId(null);
              }}
              onDrop={async (e) => {
                e.preventDefault();
                setDropSectionId(null);
                if (!dragState) return;
                if (dragState.kind === 'section') {
                  await onReorderSecs(dragState.id, sec.id);
                } else {
                  await onReorderDocs(dragState.id, sec.id);
                }
                setDragState(null);
              }}
              className={`rounded-lg transition-colors ${
                isDropTarget
                  ? 'bg-amber-50/80 ring-1 ring-amber-500/50 dark:bg-amber-950/30'
                  : ''
              }`}
            >
              {/* Section Row */}
              <div className="group flex items-center justify-between gap-1 rounded-md px-1.5 py-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-800/70">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleCollapse(sec.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <span className="truncate">{sec.name}</span>
                  <span className="font-mono-tabular text-[11px] font-normal text-slate-400">
                    ({secDocs.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerUploadForSection(sec.id)}
                  title={`Upload PDF to ${sec.name}`}
                  aria-label={`Upload PDF to ${sec.name}`}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 opacity-80 hover:bg-white hover:text-slate-900 group-hover:opacity-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white whitespace-nowrap cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  {uploadingSectionId === sec.id ? '...' : 'PDF'}
                </button>
              </div>

              {/* Section Documents */}
              {!isCollapsed && (
                <div className="ml-3 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2 dark:border-slate-800">
                  {secDocs.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => triggerUploadForSection(sec.id)}
                      className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[11px] text-slate-400 hover:bg-slate-200/50 hover:text-slate-600 dark:hover:bg-slate-800/50 dark:hover:text-slate-300 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Drop or upload PDF
                    </button>
                  ) : (
                    secDocs.map((doc) => {
                      const isActive = doc.id === activeDocumentId;
                      const isEditing = editingDocId === doc.id;
                      return (
                        <div
                          key={doc.id}
                          draggable={!isEditing}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragState({ kind: 'doc', id: doc.id });
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDropSectionId(null);
                            if (dragState?.kind === 'doc') {
                              await onReorderDocs(dragState.id, sec.id, doc.id);
                            }
                            setDragState(null);
                          }}
                          className={`group/doc flex items-center gap-1 rounded-md px-1.5 py-1.5 text-xs transition-colors ${
                            isActive
                              ? 'bg-slate-900 text-white dark:bg-amber-600 dark:text-white'
                              : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <GripVertical
                            className={`h-3 w-3 shrink-0 cursor-grab ${
                              isActive
                                ? 'text-slate-400 dark:text-amber-200'
                                : 'text-slate-300 opacity-0 group-hover/doc:opacity-100 dark:text-slate-600'
                            }`}
                          />

                          {isEditing ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!editingDocTitle.trim()) return;
                                await onRenameDocument(
                                  doc.id,
                                  editingDocTitle.trim()
                                );
                                setEditingDocId(null);
                              }}
                              className="flex flex-1 items-center gap-1"
                            >
                              <input
                                type="text"
                                value={editingDocTitle}
                                onChange={(e) =>
                                  setEditingDocTitle(e.target.value)
                                }
                                autoFocus
                                onBlur={() => setEditingDocId(null)}
                                aria-label="Rename document"
                                className="min-w-0 flex-1 rounded bg-white px-1.5 py-0.5 text-xs text-slate-900 focus:outline-none"
                              />
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectDocument(doc.id)}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0 opacity-80" />
                              <span className="truncate font-medium">
                                {doc.title}
                              </span>
                              <span
                                className={`ml-auto font-mono-tabular text-[10px] shrink-0 ${
                                  isActive
                                    ? 'text-slate-300 dark:text-amber-100'
                                    : 'text-slate-400'
                                }`}
                              >
                                {doc.pageCount}p
                              </span>
                            </button>
                          )}

                          {!isEditing && (
                            <div className="flex items-center gap-0.5 opacity-0 group-hover/doc:opacity-100 shrink-0">
                              <button
                                type="button"
                                aria-label={`Rename ${doc.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingDocId(doc.id);
                                  setEditingDocTitle(doc.title);
                                }}
                                className={`rounded p-0.5 cursor-pointer ${
                                  isActive
                                    ? 'hover:bg-slate-700 text-slate-200'
                                    : 'hover:bg-slate-300/70 text-slate-500 dark:hover:bg-slate-700'
                                }`}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${doc.title}`}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await onDeleteDocument(doc.id);
                                }}
                                className={`rounded p-0.5 cursor-pointer ${
                                  isActive
                                    ? 'hover:bg-rose-600 text-slate-200'
                                    : 'hover:bg-rose-100 hover:text-rose-700 text-slate-500 dark:hover:bg-rose-900/50'
                                }`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
