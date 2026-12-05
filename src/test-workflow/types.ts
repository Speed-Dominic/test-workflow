export type WorkspaceMode = 'notes' | 'compare';

export type NoteTag =
  | 'Fact'
  | 'Admission'
  | 'Issue'
  | 'Contradiction'
  | 'Argument';

export type HighlightColor = 'none' | 'yellow' | 'green' | 'blue' | 'rose';

export interface CaseRecord {
  id: string;
  name: string;
  caseNumber: string;
  court: string;
  parties: string;
  createdAt: number;
  updatedAt: number;
}

export interface CaseSection {
  id: string;
  caseId: string;
  name: string;
  order: number;
  isDefault?: boolean;
}

export interface CaseDocument {
  id: string;
  caseId: string;
  sectionId: string;
  title: string;
  fileName: string;
  order: number;
  pageCount: number;
  fileSize: number;
  extractedTextByPage: Record<number, string>;
  createdAt: number;
}

export interface CaseNote {
  id: string;
  caseId: string;
  htmlContent: string;
  excerptText?: string;
  tags: NoteTag[];
  highlightColor: HighlightColor;
  documentId?: string;
  documentTitle?: string;
  pageNumber?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PreparedPointsRecord {
  caseId: string;
  htmlContent: string;
  fontSize: number;
  updatedAt: number;
}

export interface ChronologyEntry {
  id: string;
  caseId: string;
  dateText: string;
  eventText: string;
  documentId?: string;
  documentTitle?: string;
  pageNumber?: number;
  createdAt: number;
}

export type PreparedPointsHotkey =
  | 'F2'
  | 'F4'
  | 'F8'
  | 'Ctrl+Space'
  | 'Alt+P';

export interface WorkspaceSettings {
  theme: 'light' | 'dark';
  preparedPointsHotkey: PreparedPointsHotkey;
  geminiApiKey: string;
}

export interface PaneSplitSizes {
  notesLeftPct: number;
  notesRightPct: number;
  compareLeftPct: number;
}

export interface GlobalSearchHit {
  id: string;
  kind: 'pdf' | 'note' | 'preparedPoints' | 'chronology';
  groupId: string;
  groupTitle: string;
  documentId?: string;
  pageNumber?: number;
  noteId?: string;
  snippet: string;
  matchLabel: string;
}

export interface GlobalSearchGroup {
  groupId: string;
  groupTitle: string;
  kind: 'pdf' | 'note' | 'preparedPoints' | 'chronology';
  hits: GlobalSearchHit[];
}

export interface CaseBackupManifest {
  formatVersion: 1;
  exportedAt: number;
  caseRecord: CaseRecord;
  sections: CaseSection[];
  documents: CaseDocument[];
  notes: CaseNote[];
  preparedPoints: PreparedPointsRecord;
  chronology: ChronologyEntry[];
  /** Present in single-file JSON backups; omitted when PDFs live in ZIP entries */
  documentBlobsBase64?: Record<string, string>;
}
