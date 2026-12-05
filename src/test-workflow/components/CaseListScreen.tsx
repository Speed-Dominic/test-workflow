import React, { useRef, useState } from 'react';
import {
  Download,
  FileArchive,
  FolderOpen,
  HelpCircle,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaseRecord } from '../types';

interface CaseListScreenProps {
  cases: CaseRecord[];
  loading: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenCase: (caseId: string) => void;
  onCreateCase: (data: {
    name: string;
    caseNumber: string;
    court: string;
    parties: string;
  }) => Promise<void>;
  onRenameCase: (caseId: string, newName: string) => Promise<void>;
  onDeleteCase: (caseId: string) => Promise<void>;
  onExportZip: (caseId: string) => Promise<void>;
  onExportJson: (caseId: string) => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
}

export const CaseListScreen: React.FC<CaseListScreenProps> = ({
  cases,
  loading,
  theme,
  onToggleTheme,
  onOpenCase,
  onCreateCase,
  onRenameCase,
  onDeleteCase,
  onExportZip,
  onExportJson,
  onImportBackup,
  onOpenShortcuts,
  onOpenSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNumber, setNewNumber] = useState('');
  const [newCourt, setNewCourt] = useState('');
  const [newParties, setNewParties] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [renamingCaseId, setRenamingCaseId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteCase, setConfirmDeleteCase] = useState<CaseRecord | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const filteredCases = cases.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [c.name, c.caseNumber, c.court, c.parties]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setFormError('Case title is required.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onCreateCase({
        name: newName.trim(),
        caseNumber: newNumber.trim() || 'Unnumbered',
        court: newCourt.trim() || 'District & Sessions Court',
        parties: newParties.trim() || newName.trim(),
      });
      setNewName('');
      setNewNumber('');
      setNewCourt('');
      setNewParties('');
      setShowCreateModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await onImportBackup(file);
      setStatusMessage(`Imported case backup "${file.name}".`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to import backup.'
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            Test Workflow
          </span>

          <nav
            aria-label="Primary actions"
            className="flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              Import Backup
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
              Shortcuts
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setShowCreateModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Case
            </button>
          </div>
        </div>
      </header>

      <input
        ref={importInputRef}
        type="file"
        accept=".zip,.json"
        className="hidden"
        onChange={handleImportChange}
      />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Case Files
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Stored locally in your browser (IndexedDB). No files or notes leave this device.
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter cases by title, number, court..."
              aria-label="Filter cases"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {statusMessage && (
          <div className="mb-5 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading local case briefs...
          </div>
        ) : filteredCases.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-base font-medium text-slate-800 dark:text-slate-200">
              {cases.length === 0
                ? 'No case briefs yet'
                : 'No cases match your filter'}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {cases.length === 0
                ? 'Create a new case brief or import a saved ZIP/JSON backup file.'
                : 'Try a different case number, party name, or court.'}
            </p>
            {cases.length === 0 && (
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Create First Case
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {filteredCases.map((c) => {
              const isRenaming = renamingCaseId === c.id;
              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!renameText.trim()) return;
                          await onRenameCase(c.id, renameText.trim());
                          setRenamingCaseId(null);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          autoFocus
                          aria-label="New case title"
                          className="w-full max-w-md rounded border border-amber-600 bg-white px-2.5 py-1 text-sm font-medium text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          className="rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white dark:bg-amber-600 cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingCaseId(null)}
                          className="rounded px-2 py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenCase(c.id)}
                          className="text-left font-display text-base font-semibold text-slate-900 hover:text-amber-700 dark:text-slate-100 dark:hover:text-amber-400 transition-colors cursor-pointer"
                        >
                          {c.name}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                            {c.caseNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{c.court}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-xs">{c.parties}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            Updated{' '}
                            {new Date(c.updatedAt).toLocaleDateString(undefined, {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenCase(c.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      title="Export ZIP backup"
                      aria-label={`Export ZIP backup for ${c.name}`}
                      onClick={async () => {
                        await onExportZip(c.id);
                        setStatusMessage(`Exported ZIP backup for "${c.name}".`);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <FileArchive className="h-3.5 w-3.5" />
                      ZIP
                    </button>
                    <button
                      type="button"
                      title="Export JSON backup"
                      aria-label={`Export JSON backup for ${c.name}`}
                      onClick={async () => {
                        await onExportJson(c.id);
                        setStatusMessage(`Exported JSON backup for "${c.name}".`);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON
                    </button>
                    <button
                      type="button"
                      aria-label={`Rename ${c.name}`}
                      onClick={() => {
                        setRenamingCaseId(c.id);
                        setRenameText(c.name);
                      }}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${c.name}`}
                      onClick={() => setConfirmDeleteCase(c)}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Case Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-case-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="create-case-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Create New Case Brief
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Standard legal sections (Index, Chronology, Petition, Annexures, Orders, Judgments, Other) will be created automatically.
            </p>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="case-name-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Case Title
                </label>
                <input
                  id="case-name-input"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Sharma Builders vs. Municipal Corp."
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="case-number-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Case Number
                  </label>
                  <input
                    id="case-number-input"
                    type="text"
                    value={newNumber}
                    onChange={(e) => setNewNumber(e.target.value)}
                    placeholder="e.g. O.M.P. 142/2025"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="case-court-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Court / Forum
                  </label>
                  <input
                    id="case-court-input"
                    type="text"
                    value={newCourt}
                    onChange={(e) => setNewCourt(e.target.value)}
                    placeholder="e.g. High Court of Delhi"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="case-parties-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Parties
                </label>
                <input
                  id="case-parties-input"
                  type="text"
                  value={newParties}
                  onChange={(e) => setNewParties(e.target.value)}
                  placeholder="Petitioner / Plaintiff vs. Respondent / Defendant"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
                >
                  {submitting ? 'Creating...' : 'Create Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteCase && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-case-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2
              id="delete-case-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Delete Case Brief?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Permanently remove{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {confirmDeleteCase.name}
              </span>{' '}
              including all uploaded PDFs, notes, chronology, and prepared points from local storage?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCase(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteCase(confirmDeleteCase.id);
                  setConfirmDeleteCase(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
