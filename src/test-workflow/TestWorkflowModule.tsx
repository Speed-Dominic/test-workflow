import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Columns2,
  Eye,
  FileArchive,
  HelpCircle,
  Maximize2,
  Moon,
  NotebookPen,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  CaseDocument,
  CaseNote,
  CaseRecord,
  CaseSection,
  ChronologyEntry,
  GlobalSearchHit,
  PaneSplitSizes,
  PreparedPointsRecord,
  WorkspaceMode,
  WorkspaceSettings,
} from './types';
import {
  createDefaultSections,
  createId,
  matchesPreparedPointsHotkey,
  reorderDocuments,
  reorderSections,
} from './utils/logic';
import {
  deleteCaseCascade,
  deleteChronologyEntry,
  deleteDocument,
  deleteNote,
  listCases,
  loadCaseBundle,
  loadPaneSplits,
  loadSettings,
  saveCase,
  saveChronologyEntry,
  saveDocuments,
  saveDocumentWithBlob,
  saveNote,
  savePaneSplits,
  savePreparedPoints,
  saveSections,
  saveSettings,
} from './storage/indexedDb';
import { ensureSampleCaseSeeded } from './storage/seedData';
import {
  exportCaseAsJson,
  exportCaseAsZip,
  importCaseBackupFile,
  triggerBlobDownload,
} from './storage/backup';
import { extractPdfTextByPage } from './services/pdfText';
import { CaseListScreen } from './components/CaseListScreen';
import { CaseTreePane } from './components/CaseTreePane';
import { PdfViewerPane, type ExcerptPayload } from './components/PdfViewerPane';
import { NotesPane } from './components/NotesPane';
import { CompareModeView } from './components/CompareModeView';
import { PreparedPointsOverlay } from './components/PreparedPointsOverlay';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ChronologyModal } from './components/ChronologyModal';
import {
  GeminiToolsModal,
  type GeminiToolTab,
} from './components/GeminiToolsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SettingsModal } from './components/SettingsModal';
import { VerticalSplitHandle } from './components/ResizableSplit';

export const TestWorkflowModule: React.FC = () => {
  const [settings, setSettings] = useState<WorkspaceSettings>(() =>
    loadSettings()
  );
  const [splits, setSplits] = useState<PaneSplitSizes>(() => loadPaneSplits());

  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [loadingCases, setLoadingCases] = useState(true);

  const [activeCase, setActiveCase] = useState<CaseRecord | null>(null);
  const [sections, setSections] = useState<CaseSection[]>([]);
  const [documents, setDocuments] = useState<CaseDocument[]>([]);
  const [notes, setNotes] = useState<CaseNote[]>([]);
  const [preparedPoints, setPreparedPoints] = useState<PreparedPointsRecord>({
    caseId: '',
    htmlContent: '',
    fontSize: 18,
    updatedAt: Date.now(),
  });
  const [chronology, setChronology] = useState<ChronologyEntry[]>([]);

  const [mode, setMode] = useState<WorkspaceMode>('notes');
  const [courtroomMode, setCourtroomMode] = useState(false);

  const [notesActiveDocId, setNotesActiveDocId] = useState<string | null>(null);
  const [notesActivePage, setNotesActivePage] = useState<number>(1);
  const [notesJump, setNotesJump] = useState<{
    page: number;
    nonce: number;
  } | null>(null);
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(
    null
  );

  const [compareLeftDocId, setCompareLeftDocId] = useState<string | null>(null);
  const [compareRightDocId, setCompareRightDocId] = useState<string | null>(
    null
  );
  const [compareLeftJump, setCompareLeftJump] = useState<{
    page: number;
    nonce: number;
  } | null>(null);
  const [compareRightJump, setCompareRightJump] = useState<{
    page: number;
    nonce: number;
  } | null>(null);

  const [uploadingSectionId, setUploadingSectionId] = useState<string | null>(
    null
  );
  const [focusPageInputNonce, setFocusPageInputNonce] = useState(0);

  const [showPreparedPoints, setShowPreparedPoints] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showChronology, setShowChronology] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [geminiModal, setGeminiModal] = useState<{
    open: boolean;
    tab: GeminiToolTab;
    passage?: string;
    sourceDocId?: string;
    compareDocBId?: string;
  }>({ open: false, tab: 'supporting' });

  const notesContainerRef = useRef<HTMLDivElement>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    saveSettings(settings);
  }, [settings]);

  // Persist pane splits
  useEffect(() => {
    savePaneSplits(splits);
  }, [splits]);

  const refreshCaseList = useCallback(async () => {
    const list = await listCases();
    setCases(list);
    return list;
  }, []);

  const openCaseById = useCallback(async (caseId: string) => {
    const bundle = await loadCaseBundle(caseId);
    if (!bundle) return;
    setActiveCase(bundle.caseRecord);
    setSections(bundle.sections);
    setDocuments(bundle.documents);
    setNotes(bundle.notes);
    setPreparedPoints(bundle.preparedPoints);
    setChronology(bundle.chronology);

    const firstDoc = bundle.documents[0] ?? null;
    const annexP4 =
      bundle.documents.find((d) => d.title.includes('P-4')) ??
      bundle.documents[1] ??
      firstDoc;
    setNotesActiveDocId(firstDoc?.id ?? null);
    setNotesActivePage(1);
    setCompareLeftDocId(firstDoc?.id ?? null);
    setCompareRightDocId(annexP4?.id ?? null);
    setMode('notes');
    setCourtroomMode(false);
    setShowPreparedPoints(false);
  }, []);

  // Bootstrap IndexedDB & seed initial demo case
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await ensureSampleCaseSeeded();
        const list = await refreshCaseList();
        if (cancelled) return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1' && list.length > 0) {
          await openCaseById(list[0].id);
        }
      } finally {
        if (!cancelled) setLoadingCases(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshCaseList, openCaseById]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Esc closes Prepared Points overlay or modals
      if (e.key === 'Escape') {
        if (showPreparedPoints) {
          e.preventDefault();
          setShowPreparedPoints(false);
          return;
        }
        if (showGlobalSearch) {
          setShowGlobalSearch(false);
          return;
        }
        if (showChronology) {
          setShowChronology(false);
          return;
        }
        if (showShortcuts) {
          setShowShortcuts(false);
          return;
        }
        if (showSettings) {
          setShowSettings(false);
          return;
        }
        if (geminiModal.open) {
          setGeminiModal((g) => ({ ...g, open: false }));
          return;
        }
      }

      // Prepared Points Hotkey (F2 or Ctrl+Space or user setting) works everywhere in active case
      if (
        activeCase &&
        matchesPreparedPointsHotkey(e, settings.preparedPointsHotkey)
      ) {
        e.preventDefault();
        setShowPreparedPoints((v) => !v);
        return;
      }

      // Ctrl+1 / Ctrl+2 mode switching
      if (activeCase && (e.ctrlKey || e.metaKey) && e.key === '1') {
        e.preventDefault();
        setCourtroomMode(false);
        setMode('notes');
        return;
      }
      if (activeCase && (e.ctrlKey || e.metaKey) && e.key === '2') {
        e.preventDefault();
        setMode('compare');
        return;
      }

      // Ctrl+K Global Search
      if (activeCase && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowGlobalSearch((v) => !v);
        return;
      }

      // Ctrl+G Go to page
      if (activeCase && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setFocusPageInputNonce((n) => n + 1);
        return;
      }

      // ? Help dialog when not typing inside inputs/editors
      if (!isEditingText && e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCase,
    settings.preparedPointsHotkey,
    showPreparedPoints,
    showGlobalSearch,
    showChronology,
    showShortcuts,
    showSettings,
    geminiModal.open,
  ]);

  // Case CRUD
  const handleCreateCase = async (data: {
    name: string;
    caseNumber: string;
    court: string;
    parties: string;
  }) => {
    const now = Date.now();
    const caseId = createId('case');
    const newCase: CaseRecord = {
      id: caseId,
      name: data.name,
      caseNumber: data.caseNumber,
      court: data.court,
      parties: data.parties,
      createdAt: now,
      updatedAt: now,
    };
    const defaultSections = createDefaultSections(caseId);
    await saveCase(newCase);
    await saveSections(defaultSections);
    await savePreparedPoints({
      caseId,
      htmlContent: '',
      fontSize: 18,
      updatedAt: now,
    });
    await refreshCaseList();
    await openCaseById(caseId);
  };

  const handleRenameCase = async (caseId: string, newName: string) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;
    const updated = { ...target, name: newName, updatedAt: Date.now() };
    await saveCase(updated);
    if (activeCase?.id === caseId) setActiveCase(updated);
    await refreshCaseList();
  };

  const handleDeleteCase = async (caseId: string) => {
    await deleteCaseCascade(caseId);
    if (activeCase?.id === caseId) setActiveCase(null);
    await refreshCaseList();
  };

  const handleExportZip = async (caseId: string) => {
    const { blob, fileName } = await exportCaseAsZip(caseId);
    triggerBlobDownload(blob, fileName);
  };

  const handleExportJson = async (caseId: string) => {
    const { blob, fileName } = await exportCaseAsJson(caseId);
    triggerBlobDownload(blob, fileName);
  };

  const handleImportBackup = async (file: File) => {
    await importCaseBackupFile(file);
    await refreshCaseList();
  };

  // Sections & Documents inside active case
  const handleAddSection = async (name: string) => {
    if (!activeCase) return;
    const maxOrder = sections.reduce((m, s) => Math.max(m, s.order), -1);
    const sec: CaseSection = {
      id: createId('sec'),
      caseId: activeCase.id,
      name,
      order: maxOrder + 1,
      isDefault: false,
    };
    const next = [...sections, sec];
    setSections(next);
    await saveSections([sec]);
  };

  const handleUploadPdfs = async (sectionId: string, files: FileList) => {
    if (!activeCase) return;
    setUploadingSectionId(sectionId);
    try {
      const existingInSec = documents.filter((d) => d.sectionId === sectionId);
      let nextOrder = existingInSec.reduce(
        (m, d) => Math.max(m, d.order),
        -1
      );
      const addedDocs: CaseDocument[] = [];

      for (const file of Array.from(files)) {
        nextOrder += 1;
        const buf = await file.arrayBuffer();
        let pageCount = 1;
        let extractedTextByPage: Record<number, string> = {};
        try {
          const parsed = await extractPdfTextByPage(buf);
          pageCount = parsed.pageCount;
          extractedTextByPage = parsed.extractedTextByPage;
        } catch {
          pageCount = 1;
        }

        const cleanTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
        const doc: CaseDocument = {
          id: createId('doc'),
          caseId: activeCase.id,
          sectionId,
          title: cleanTitle || file.name,
          fileName: file.name,
          order: nextOrder,
          pageCount,
          fileSize: buf.byteLength,
          extractedTextByPage,
          createdAt: Date.now(),
        };

        await saveDocumentWithBlob(doc, buf);
        addedDocs.push(doc);
      }

      if (addedDocs.length > 0) {
        setDocuments((prev) => [...prev, ...addedDocs]);
        setNotesActiveDocId(addedDocs[0].id);
        setNotesActivePage(1);
        if (!compareLeftDocId) setCompareLeftDocId(addedDocs[0].id);
        if (!compareRightDocId) {
          setCompareRightDocId(addedDocs[1]?.id ?? addedDocs[0].id);
        }
      }
    } finally {
      setUploadingSectionId(null);
    }
  };

  const handleReorderDocs = async (
    draggedDocId: string,
    targetSectionId: string,
    targetDocId?: string
  ) => {
    const next = reorderDocuments(
      documents,
      draggedDocId,
      targetSectionId,
      targetDocId
    );
    setDocuments(next);
    await saveDocuments(next);
  };

  const handleReorderSecs = async (
    draggedSectionId: string,
    targetSectionId: string
  ) => {
    const next = reorderSections(sections, draggedSectionId, targetSectionId);
    setSections(next);
    await saveSections(next);
  };

  const handleRenameDocument = async (docId: string, title: string) => {
    const target = documents.find((d) => d.id === docId);
    if (!target) return;
    const updated = { ...target, title };
    setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
    await saveDocuments([updated]);
  };

  const handleDeleteDocument = async (docId: string) => {
    await deleteDocument(docId);
    const remaining = documents.filter((d) => d.id !== docId);
    setDocuments(remaining);
    if (notesActiveDocId === docId) {
      setNotesActiveDocId(remaining[0]?.id ?? null);
    }
    if (compareLeftDocId === docId) {
      setCompareLeftDocId(remaining[0]?.id ?? null);
    }
    if (compareRightDocId === docId) {
      setCompareRightDocId(remaining[0]?.id ?? null);
    }
  };

  // Notes & Excerpts
  const handleCreateNote = async (initial?: Partial<CaseNote>) => {
    if (!activeCase) return;
    const now = Date.now();
    const newNote: CaseNote = {
      id: createId('note'),
      caseId: activeCase.id,
      htmlContent: initial?.htmlContent ?? '<p></p>',
      excerptText: initial?.excerptText,
      tags: initial?.tags ?? [],
      highlightColor: initial?.highlightColor ?? 'none',
      documentId: initial?.documentId,
      documentTitle: initial?.documentTitle,
      pageNumber: initial?.pageNumber,
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [newNote, ...prev]);
    setHighlightedNoteId(newNote.id);
    await saveNote(newNote);
  };

  const handleUpdateNote = async (updated: CaseNote) => {
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    await saveNote(updated);
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    await deleteNote(noteId);
  };

  const handleSendExcerptToNotes = async (payload: ExcerptPayload) => {
    await handleCreateNote({
      excerptText: payload.text,
      htmlContent: '<p></p>',
      tags: ['Fact'],
      highlightColor: 'yellow',
      documentId: payload.documentId,
      documentTitle: payload.documentTitle,
      pageNumber: payload.pageNumber,
    });
    if (mode === 'compare' && !courtroomMode) {
      setMode('notes');
    }
  };

  const handleJumpToSource = (docId: string, pageNumber: number) => {
    if (mode === 'compare') {
      setCompareLeftDocId(docId);
      setCompareLeftJump({ page: pageNumber, nonce: Date.now() });
    } else {
      setNotesActiveDocId(docId);
      setNotesJump({ page: pageNumber, nonce: Date.now() });
    }
  };

  const handleGlobalSearchHit = (hit: GlobalSearchHit) => {
    if (hit.kind === 'preparedPoints') {
      setShowPreparedPoints(true);
      return;
    }
    if (hit.kind === 'chronology') {
      if (hit.documentId && hit.pageNumber) {
        handleJumpToSource(hit.documentId, hit.pageNumber);
      } else {
        setShowChronology(true);
      }
      return;
    }
    if (hit.kind === 'note' && hit.noteId) {
      setCourtroomMode(false);
      setMode('notes');
      setHighlightedNoteId(hit.noteId);
      if (hit.documentId && hit.pageNumber) {
        setNotesActiveDocId(hit.documentId);
        setNotesJump({ page: hit.pageNumber, nonce: Date.now() });
      }
      return;
    }
    if (hit.documentId) {
      handleJumpToSource(hit.documentId, hit.pageNumber ?? 1);
    }
  };

  // Chronology
  const handleAddChronology = async (data: {
    dateText: string;
    eventText: string;
    documentId?: string;
    documentTitle?: string;
    pageNumber?: number;
  }) => {
    if (!activeCase) return;
    const entry: ChronologyEntry = {
      id: createId('chr'),
      caseId: activeCase.id,
      dateText: data.dateText,
      eventText: data.eventText,
      documentId: data.documentId,
      documentTitle: data.documentTitle,
      pageNumber: data.pageNumber,
      createdAt: Date.now(),
    };
    setChronology((prev) => [...prev, entry]);
    await saveChronologyEntry(entry);
  };

  const handleDeleteChronology = async (id: string) => {
    setChronology((prev) => prev.filter((c) => c.id !== id));
    await deleteChronologyEntry(id);
  };

  // Prepared Points
  const handleUpdatePreparedPoints = async (next: PreparedPointsRecord) => {
    setPreparedPoints(next);
    await savePreparedPoints(next);
  };

  // OCR update
  const handleUpdateDocumentOcrText = async (
    docId: string,
    pageUpdates: Record<number, string>
  ) => {
    const target = documents.find((d) => d.id === docId);
    if (!target) return;
    const updated: CaseDocument = {
      ...target,
      extractedTextByPage: {
        ...target.extractedTextByPage,
        ...pageUpdates,
      },
    };
    setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
    await saveDocuments([updated]);
  };

  // Drag handlers for Notes Mode 3-pane widths
  const handleDragNotesLeft = (deltaPx: number) => {
    const el = notesContainerRef.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (w <= 0) return;
    const deltaPct = (deltaPx / w) * 100;
    setSplits((prev) => {
      const nextLeft = Math.max(
        14,
        Math.min(36, prev.notesLeftPct + deltaPct)
      );
      if (100 - nextLeft - prev.notesRightPct < 28) return prev;
      return { ...prev, notesLeftPct: nextLeft };
    });
  };

  const handleDragNotesRight = (deltaPx: number) => {
    const el = notesContainerRef.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (w <= 0) return;
    const deltaPct = (deltaPx / w) * 100;
    setSplits((prev) => {
      const nextRight = Math.max(
        20,
        Math.min(48, prev.notesRightPct - deltaPct)
      );
      if (100 - prev.notesLeftPct - nextRight < 28) return prev;
      return { ...prev, notesRightPct: nextRight };
    });
  };

  const activeNotesDoc =
    documents.find((d) => d.id === notesActiveDocId) ?? null;
  const centerWidthPct = Math.max(
    28,
    100 - splits.notesLeftPct - splits.notesRightPct
  );

  return (
    <div className="h-full w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {!activeCase ? (
        <CaseListScreen
          cases={cases}
          loading={loadingCases}
          theme={settings.theme}
          onToggleTheme={() =>
            setSettings((s) => ({
              ...s,
              theme: s.theme === 'light' ? 'dark' : 'light',
            }))
          }
          onOpenCase={openCaseById}
          onCreateCase={handleCreateCase}
          onRenameCase={handleRenameCase}
          onDeleteCase={handleDeleteCase}
          onExportZip={handleExportZip}
          onExportJson={handleExportJson}
          onImportBackup={handleImportBackup}
          onOpenShortcuts={() => setShowShortcuts(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      ) : (
        <div className="flex h-screen flex-col overflow-hidden">
          {/* Workspace Top Bar (hidden in Courtroom Mode) */}
          {!courtroomMode && (
            <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              {/* Breadcrumb & Back */}
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCase(null);
                    refreshCaseList();
                  }}
                  aria-label="Back to case list"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Cases
                </button>
                <span className="text-slate-300 dark:text-slate-700">/</span>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {activeCase.name}
                  </h1>
                </div>
                <span className="hidden lg:inline font-mono-tabular text-xs text-slate-400 whitespace-nowrap shrink-0">
                  {activeCase.caseNumber}
                </span>
              </div>

              {/* Center Mode Switcher */}
              <div
                role="tablist"
                aria-label="Workspace mode"
                className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'notes'}
                  onClick={() => setMode('notes')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'notes'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  Notes Mode
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'compare'}
                  onClick={() => setMode('compare')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'compare'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Compare Mode
                </button>
              </div>

              {/* Right Workspace Tools */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowGlobalSearch(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Search</span>
                </button>

                <button
                  type="button"
                  aria-label="Open Chronology Helper"
                  onClick={() => setShowChronology(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Chronology</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPreparedPoints((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    showPreparedPoints
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Prepared Points ({settings.preparedPointsHotkey})
                </button>

                <button
                  type="button"
                  title="Courtroom Mode (distraction-free dual view)"
                  onClick={() => {
                    setMode('compare');
                    setCourtroomMode(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">Courtroom</span>
                </button>

                <button
                  type="button"
                  title="Optional Gemini AI Tools"
                  aria-label="Gemini AI Tools"
                  onClick={() =>
                    setGeminiModal({
                      open: true,
                      tab: 'supporting',
                      sourceDocId: notesActiveDocId ?? undefined,
                    })
                  }
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-amber-600" />
                </button>

                <button
                  type="button"
                  title="Export Case ZIP Backup"
                  aria-label="Export Case ZIP Backup"
                  onClick={() => handleExportZip(activeCase.id)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileArchive className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  aria-label={`Switch to ${settings.theme === 'light' ? 'dark' : 'light'} theme`}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      theme: s.theme === 'light' ? 'dark' : 'light',
                    }))
                  }
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {settings.theme === 'light' ? (
                    <Moon className="h-4 w-4" />
                  ) : (
                    <Sun className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Keyboard shortcuts"
                  onClick={() => setShowShortcuts(true)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  aria-label="Settings"
                  onClick={() => setShowSettings(true)}
                  className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </header>
          )}

          {/* Main Workspace Area */}
          <main className="min-h-0 flex-1 overflow-hidden">
            {mode === 'notes' ? (
              <div
                ref={notesContainerRef}
                className="flex h-full w-full overflow-hidden"
              >
                {/* Left Pane: Case File Tree */}
                <div
                  style={{ width: `${splits.notesLeftPct}%` }}
                  className="h-full min-w-[180px] overflow-hidden"
                >
                  <CaseTreePane
                    sections={sections}
                    documents={documents}
                    activeDocumentId={notesActiveDocId}
                    uploadingSectionId={uploadingSectionId}
                    onSelectDocument={(id) => {
                      setNotesActiveDocId(id);
                      setNotesActivePage(1);
                    }}
                    onAddSection={handleAddSection}
                    onUploadPdfs={handleUploadPdfs}
                    onReorderDocs={handleReorderDocs}
                    onReorderSecs={handleReorderSecs}
                    onRenameDocument={handleRenameDocument}
                    onDeleteDocument={handleDeleteDocument}
                  />
                </div>

                <VerticalSplitHandle
                  onDragDelta={handleDragNotesLeft}
                  ariaLabel="Resize case file tree and PDF viewer"
                />

                {/* Centre Pane: PDF Viewer */}
                <div
                  style={{ width: `${centerWidthPct}%` }}
                  className="h-full min-w-[260px] overflow-hidden"
                >
                  <PdfViewerPane
                    paneId="notes-center"
                    document={activeNotesDoc}
                    jumpToPage={notesJump}
                    focusPageInputNonce={focusPageInputNonce}
                    onActivePageChange={setNotesActivePage}
                    onSendExcerpt={handleSendExcerptToNotes}
                    hasGeminiKey={Boolean(settings.geminiApiKey.trim())}
                    onSuggestSupporting={(payload) =>
                      setGeminiModal({
                        open: true,
                        tab: 'supporting',
                        passage: payload.text,
                        sourceDocId: payload.documentId,
                      })
                    }
                  />
                </div>

                <VerticalSplitHandle
                  onDragDelta={handleDragNotesRight}
                  ariaLabel="Resize PDF viewer and typed notes page"
                />

                {/* Right Pane: Typed Notes Page */}
                <div
                  style={{ width: `${splits.notesRightPct}%` }}
                  className="h-full min-w-[240px] overflow-hidden"
                >
                  <NotesPane
                    notes={notes}
                    activeDocumentId={notesActiveDocId}
                    activeDocumentTitle={activeNotesDoc?.title ?? null}
                    activePageNumber={notesActivePage}
                    highlightedNoteId={highlightedNoteId}
                    onCreateNote={handleCreateNote}
                    onUpdateNote={handleUpdateNote}
                    onDeleteNote={handleDeleteNote}
                    onJumpToSource={handleJumpToSource}
                  />
                </div>
              </div>
            ) : (
              <CompareModeView
                documents={documents}
                leftDocId={compareLeftDocId}
                rightDocId={compareRightDocId}
                onChangeLeftDoc={setCompareLeftDocId}
                onChangeRightDoc={setCompareRightDocId}
                leftSplitPct={splits.compareLeftPct}
                onChangeLeftSplitPct={(pct) =>
                  setSplits((s) => ({ ...s, compareLeftPct: pct }))
                }
                leftJump={compareLeftJump}
                rightJump={compareRightJump}
                focusPageInputNonce={focusPageInputNonce}
                courtroomMode={courtroomMode}
                onExitCourtroomMode={() => setCourtroomMode(false)}
                onTogglePreparedPoints={() =>
                  setShowPreparedPoints((v) => !v)
                }
                preparedPointsHotkeyLabel={settings.preparedPointsHotkey}
                onSendExcerpt={handleSendExcerptToNotes}
                hasGeminiKey={Boolean(settings.geminiApiKey.trim())}
                onOpenFindContradictions={(docA, docB) =>
                  setGeminiModal({
                    open: true,
                    tab: 'contradictions',
                    sourceDocId: docA,
                    compareDocBId: docB,
                  })
                }
              />
            )}
          </main>

          {/* Prepared Points Hotkey Overlay */}
          <PreparedPointsOverlay
            open={showPreparedPoints}
            record={preparedPoints}
            hotkeyLabel={settings.preparedPointsHotkey}
            onClose={() => setShowPreparedPoints(false)}
            onUpdate={handleUpdatePreparedPoints}
          />

          {/* Global Search Modal */}
          <GlobalSearchModal
            open={showGlobalSearch}
            documents={documents}
            notes={notes}
            preparedPoints={preparedPoints}
            chronology={chronology}
            onClose={() => setShowGlobalSearch(false)}
            onSelectHit={handleGlobalSearchHit}
          />

          {/* Chronology Modal */}
          <ChronologyModal
            open={showChronology}
            entries={chronology}
            documents={documents}
            onClose={() => setShowChronology(false)}
            onAddEntry={handleAddChronology}
            onDeleteEntry={handleDeleteChronology}
            onJumpToSource={handleJumpToSource}
          />

          {/* Optional Gemini Tools Modal */}
          <GeminiToolsModal
            open={geminiModal.open}
            initialTab={geminiModal.tab}
            initialPassage={geminiModal.passage}
            initialSourceDocId={geminiModal.sourceDocId}
            initialCompareDocBId={geminiModal.compareDocBId}
            documents={documents}
            apiKey={settings.geminiApiKey}
            onClose={() => setGeminiModal((g) => ({ ...g, open: false }))}
            onOpenSettings={() => setShowSettings(true)}
            onJumpToSource={handleJumpToSource}
            onUpdateDocumentOcrText={handleUpdateDocumentOcrText}
          />
        </div>
      )}

      {/* Keyboard Shortcuts Help Dialog */}
      <ShortcutsModal
        open={showShortcuts}
        configuredHotkey={settings.preparedPointsHotkey}
        onClose={() => setShowShortcuts(false)}
      />

      {/* Settings Dialog */}
      <SettingsModal
        open={showSettings}
        settings={settings}
        onSave={setSettings}
        onClose={() => setShowSettings(false)}
      />
    </div>
  );
};
