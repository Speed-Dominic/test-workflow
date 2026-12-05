# Test Workflow

**Test Workflow** is a browser-local case-preparation workspace for advocates, built for desktop and laptop use with mouse and keyboard. All case briefs, uploaded PDFs, notes, chronologies, and courtroom points are stored locally in the browser using IndexedDB—no files or notes are uploaded to any server.

The workspace is structured as a self-contained module (`src/test-workflow/`) with its own data layer, storage engine, and top-level component (`TestWorkflowModule`) so it can later be mounted directly as a menu item inside **Chamber Drafts**.

---

## Features

### Case Management & Backup (Screen 0)
- Create, open, filter, rename, and delete case briefs (name, case number, court, parties).
- Pre-populated sample brief (*Rajeshwar Prasad vs. State of U.P. & Ors.*) with generated multi-page PDFs (including a Hindi/English scanned extract) for immediate evaluation.
- Export and restore complete cases—including PDFs, sections, extracted text, notes, chronology, and prepared points—as a single `.zip` or `.json` backup file.

### Notes Mode (`Ctrl+1`)
A three-pane resizable workspace whose divider widths persist across sessions:
- **Left Pane — Case File Tree**: Collapsible sections (`Index`, `Chronology`, `Petition`, `Annexures`, `Orders`, `Judgments`, `Other`) with support for adding custom sections, multi-PDF upload, renaming/deleting documents, and drag-and-drop reordering of documents and sections.
- **Centre Pane — PDF Viewer**: Continuous multi-page scrolling via `pdf.js` (`react-pdf`), zoom controls, page jump (`Ctrl+G`), and in-document text search. Selecting text and pressing `Ctrl+Shift+E` (or clicking **Send to Notes**) quotes the passage directly into the notes page with an automatic source link.
- **Right Pane — Typed Notes Page**: Keyboard-first rich-text editor supporting headings (`H2`, `H3`), bold, italic, bullet/numbered lists, highlight colours, tags (`Fact`, `Admission`, `Issue`, `Contradiction`, `Argument`), tag/text filtering, autosave, and clickable citation chips (e.g., `Annexure P-4, p. 2`) that jump the viewer straight to that document and page.

### Compare Mode (`Ctrl+2`) & Courtroom Mode
- **Side-by-Side Comparison**: Two independent PDF panes with per-pane document selectors, independent zoom, page jump, and search, plus an optional **Sync Scroll** toggle and draggable split divider.
- **Courtroom Mode**: Distraction-free toggle that hides menus and sidebars to display only the two documents alongside a minimal floating bar and the Prepared Points overlay.

### Prepared Points Hotkey Overlay (`F2` / `Ctrl+Space`)
- Toggles a semi-transparent slide-over drawer holding the case's **Prepared Points** page so documents remain partially visible underneath.
- Adjustable reading font size (`+` / `-` from `14px` to `34px`), scrollable, rich-text editable with autosave, and dismissed instantly with `F2`, `Ctrl+Space`, or `Esc`.

### Search, Chronology, Themes & Unicode
- **Global Search (`Ctrl+K`)**: Searches across extracted PDF text (per page), typed notes, prepared points, and chronology, grouping results by document and opening directly at the matching page.
- **Chronology Helper**: Add date, event summary, and source (document + page), sort chronologically (`DD.MM.YYYY`, `YYYY-MM-DD`, or natural text dates), and jump to any linked page.
- **Full Unicode Support**: Configured with `Noto Sans Devanagari` across headings, notes, search, chronology, and prepared points for Hindi (Devanagari) and English workflows.
- **Light & Dark Themes**: Persisted across sessions.

### Optional Gemini AI Tools
Available once you enter your own Gemini API key in **Settings** (stored strictly in browser `localStorage` and used only when explicitly invoked):
- **Suggest Supporting Docs**: Matches a selected passage against other documents in the case file and lists relevant page links.
- **Find Contradictions**: Compares two chosen documents for mismatches in dates, facts, or claims.
- **Hindi & English OCR**: Renders scanned PDF pages to images, extracts Hindi (Devanagari) and English text, and saves the text locally into the case's IndexedDB search index.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `F2` or `Ctrl + Space` | Toggle Prepared Points overlay (`Esc` hides) |
| `Ctrl + 1` | Switch to Notes Mode |
| `Ctrl + 2` | Switch to Compare Mode |
| `Ctrl + Shift + E` | Send selected PDF text to Typed Notes as a quoted excerpt |
| `Ctrl + K` | Open Global Search |
| `Ctrl + G` | Jump to page number in active PDF viewer |
| `?` | Open Keyboard Shortcuts help dialog |

---

## Tech Stack

- **UI**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **PDF Viewing & Generation**: `react-pdf`, `pdfjs-dist`, `pdf-lib`
- **Local Storage & Backups**: Browser IndexedDB (`test_workflow_db`), `localStorage`, `jszip`
- **Optional AI**: `@google/genai` (`gemini-4-hydrogen`)

---

## Module Architecture

```text
src/
├── App.tsx                                # Mounts <TestWorkflowModule />
├── index.css                              # Tailwind v4, dark variant, PDF layer styles
└── test-workflow/
    ├── TestWorkflowModule.tsx             # Self-contained top-level entry component
    ├── types.ts                           # Case, Section, Document, Note, Chronology models
    ├── components/
    │   ├── CaseListScreen.tsx             # Screen 0: Case list & backup import/export
    │   ├── CaseTreePane.tsx               # Collapsible drag-and-drop file tree
    │   ├── PdfViewerPane.tsx              # Multi-page PDF viewer, zoom, search, selection
    │   ├── NotesPane.tsx                  # Rich-text notes page, tags, link chips
    │   ├── CompareModeView.tsx            # Dual PDF panes, sync scroll, courtroom bar
    │   ├── PreparedPointsOverlay.tsx      # Semi-transparent hotkey reading/editing drawer
    │   ├── GlobalSearchModal.tsx          # Ctrl+K search grouped by document
    │   ├── ChronologyModal.tsx            # Sortable date-event-source table
    │   ├── GeminiToolsModal.tsx           # Supporting docs, contradictions, OCR
    │   ├── ResizableSplit.tsx             # Draggable pane dividers
    │   ├── SettingsModal.tsx              # Theme, hotkey, browser-only Gemini key
    │   └── ShortcutsModal.tsx             # ? shortcuts reference
    ├── services/
    │   ├── pdfText.ts                     # PDF.js worker, page text & image extraction
    │   └── geminiService.ts               # Optional Gemini API calls
    ├── storage/
    │   ├── indexedDb.ts                   # IndexedDB persistence & preferences
    │   ├── backup.ts                      # ZIP / JSON export & import
    │   └── seedData.ts                    # Initial sample case generator
    └── utils/
        ├── logic.ts                       # Pure sorting, reordering, search, filtering
        └── logic.test.ts                  # Node test runner unit tests
```

To embed this workspace inside **Chamber Drafts**, import and mount `<TestWorkflowModule />` from `src/test-workflow/TestWorkflowModule.tsx`.

---

## Development & Scripts

```bash
# Install dependencies
npm install

# Start development server on http://localhost:3000
npm run dev

# Type-check with TypeScript
npm run lint

# Run unit tests for core pure logic
npx tsx --test src/test-workflow/utils/logic.test.ts

# Build for production
npm run build
```
