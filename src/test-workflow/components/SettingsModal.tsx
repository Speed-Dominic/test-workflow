import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { PreparedPointsHotkey, WorkspaceSettings } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: WorkspaceSettings;
  onSave: (next: WorkspaceSettings) => void;
  onClose: () => void;
}

const HOTKEYS: PreparedPointsHotkey[] = [
  'F2',
  'F4',
  'F8',
  'Ctrl+Space',
  'Alt+P',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onSave,
  onClose,
}) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(settings.theme);
  const [hotkey, setHotkey] = useState<PreparedPointsHotkey>(
    settings.preparedPointsHotkey
  );
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      theme,
      preparedPointsHotkey: hotkey,
      geminiApiKey: geminiKey.trim(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Workspace Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {/* Theme */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Appearance Theme
            </span>
            <div className="mt-1.5 flex gap-2">
              {(['light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors cursor-pointer ${
                    theme === mode
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-600 dark:bg-amber-600'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {mode} Mode
                </button>
              ))}
            </div>
          </div>

          {/* Prepared Points Hotkey */}
          <div>
            <label
              htmlFor="hotkey-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Prepared Points Overlay Hotkey (Ctrl+Space also works)
            </label>
            <select
              id="hotkey-select"
              value={hotkey}
              onChange={(e) =>
                setHotkey(e.target.value as PreparedPointsHotkey)
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {HOTKEYS.map((hk) => (
                <option key={hk} value={hk}>
                  {hk}
                </option>
              ))}
            </select>
          </div>

          {/* Optional Gemini API Key (Browser-Only) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <label
              htmlFor="gemini-key-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Optional Gemini API Key (Browser-Only)
            </label>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Used only if you invoke Suggest Supporting Docs, Find Contradictions, or Hindi/English OCR. Stored exclusively in this browser’s localStorage and sent directly to Google’s Gemini API only on your explicit click—never to any app server.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <input
                id="gemini-key-input"
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIza... (optional)"
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-amber-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {geminiKey && (
                <button
                  type="button"
                  onClick={() => setGeminiKey('')}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-500 cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
