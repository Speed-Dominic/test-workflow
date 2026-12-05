import type {
  CaseBackupManifest,
  CaseDocument,
  CaseNote,
  CaseSection,
  ChronologyEntry,
  GlobalSearchGroup,
  GlobalSearchHit,
  NoteTag,
  PreparedPointsHotkey,
  PreparedPointsRecord,
} from '../types';

export const DEFAULT_SECTION_NAMES = [
  'Index',
  'Chronology',
  'Petition',
  'Annexures',
  'Orders',
  'Judgments',
  'Other',
] as const;

export const NOTE_TAGS: NoteTag[] = [
  'Fact',
  'Admission',
  'Issue',
  'Contradiction',
  'Argument',
];

export function createId(prefix = 'tw'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultSections(caseId: string): CaseSection[] {
  return DEFAULT_SECTION_NAMES.map((name, idx) => ({
    id: createId('sec'),
    caseId,
    name,
    order: idx,
    isDefault: true,
  }));
}

export function formatSourceChip(
  documentTitle?: string,
  pageNumber?: number
): string | null {
  if (!documentTitle) return null;
  if (pageNumber && pageNumber > 0) {
    return `${documentTitle}, p. ${pageNumber}`;
  }
  return documentTitle;
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function reorderSections(
  sections: CaseSection[],
  draggedSectionId: string,
  targetSectionId: string
): CaseSection[] {
  if (draggedSectionId === targetSectionId) return sections;
  const sorted = [...sections].sort((a, b) => a.order - b.order);
  const fromIdx = sorted.findIndex((s) => s.id === draggedSectionId);
  const toIdx = sorted.findIndex((s) => s.id === targetSectionId);
  if (fromIdx === -1 || toIdx === -1) return sections;

  const [moved] = sorted.splice(fromIdx, 1);
  sorted.splice(toIdx, 0, moved);

  return sorted.map((s, idx) => ({ ...s, order: idx }));
}

export function reorderDocuments(
  documents: CaseDocument[],
  draggedDocId: string,
  targetSectionId: string,
  targetDocId?: string
): CaseDocument[] {
  const dragged = documents.find((d) => d.id === draggedDocId);
  if (!dragged) return documents;

  const remaining = documents.filter((d) => d.id !== draggedDocId);
  const targetSectionDocs = remaining
    .filter((d) => d.sectionId === targetSectionId)
    .sort((a, b) => a.order - b.order);

  let insertIdx = targetSectionDocs.length;
  if (targetDocId) {
    const foundIdx = targetSectionDocs.findIndex((d) => d.id === targetDocId);
    if (foundIdx !== -1) {
      insertIdx = foundIdx;
    }
  }

  const movedDoc: CaseDocument = { ...dragged, sectionId: targetSectionId };
  targetSectionDocs.splice(insertIdx, 0, movedDoc);

  const reindexedTarget = targetSectionDocs.map((d, idx) => ({
    ...d,
    order: idx,
  }));

  const otherDocs = remaining.filter((d) => d.sectionId !== targetSectionId);
  // Reindex source section if moved across sections
  const sourceSectionId = dragged.sectionId;
  const normalizedOthers =
    sourceSectionId === targetSectionId
      ? otherDocs
      : otherDocs.map((d) => {
          if (d.sectionId !== sourceSectionId) return d;
          const siblings = otherDocs
            .filter((x) => x.sectionId === sourceSectionId)
            .sort((a, b) => a.order - b.order);
          const newOrder = siblings.findIndex((x) => x.id === d.id);
          return { ...d, order: newOrder };
        });

  return [...normalizedOthers, ...reindexedTarget];
}

export function parseChronologyDate(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.MAX_SAFE_INTEGER;

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    return Date.UTC(y, m, d);
  }

  // Indian / Commonwealth DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(trimmed);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]) - 1;
    let y = Number(dmyMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    return Date.UTC(y, m, d);
  }

  // Natural language dates like "14 Mar 2024" or "March 14, 2024"
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return parsed;
  }

  return Number.MAX_SAFE_INTEGER;
}

export function sortChronologyEntries(
  entries: ChronologyEntry[],
  direction: 'asc' | 'desc' = 'asc'
): ChronologyEntry[] {
  return [...entries].sort((a, b) => {
    const ta = parseChronologyDate(a.dateText);
    const tb = parseChronologyDate(b.dateText);
    if (ta !== tb) {
      return direction === 'asc' ? ta - tb : tb - ta;
    }
    return direction === 'asc'
      ? a.createdAt - b.createdAt
      : b.createdAt - a.createdAt;
  });
}

export function filterNotes(
  notes: CaseNote[],
  query: string,
  activeTag: NoteTag | 'All'
): CaseNote[] {
  const q = query.trim().toLowerCase();
  return notes.filter((note) => {
    if (activeTag !== 'All' && !note.tags.includes(activeTag)) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      stripHtmlToText(note.htmlContent),
      note.excerptText ?? '',
      note.documentTitle ?? '',
      note.tags.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function buildSnippet(text: string, query: string, radius = 70): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(clean.length, idx + query.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export function runGlobalSearch(params: {
  query: string;
  documents: CaseDocument[];
  notes: CaseNote[];
  preparedPoints?: PreparedPointsRecord;
  chronology?: ChronologyEntry[];
}): GlobalSearchGroup[] {
  const q = params.query.trim();
  if (!q) return [];
  const qLower = q.toLowerCase();
  const groupsMap = new Map<string, GlobalSearchGroup>();

  const pushHit = (hit: GlobalSearchHit) => {
    const existing = groupsMap.get(hit.groupId);
    if (existing) {
      existing.hits.push(hit);
    } else {
      groupsMap.set(hit.groupId, {
        groupId: hit.groupId,
        groupTitle: hit.groupTitle,
        kind: hit.kind,
        hits: [hit],
      });
    }
  };

  for (const doc of params.documents) {
    const pageNums = Object.keys(doc.extractedTextByPage || {})
      .map(Number)
      .sort((a, b) => a - b);

    for (const pageNum of pageNums) {
      const pageText = doc.extractedTextByPage[pageNum] || '';
      if (pageText.toLowerCase().includes(qLower)) {
        pushHit({
          id: `${doc.id}_p_${pageNum}`,
          kind: 'pdf',
          groupId: doc.id,
          groupTitle: doc.title,
          documentId: doc.id,
          pageNumber: pageNum,
          matchLabel: `Page ${pageNum}`,
          snippet: buildSnippet(pageText, q),
        });
      }
    }
  }

  for (const note of params.notes) {
    const plain = [stripHtmlToText(note.htmlContent), note.excerptText ?? '']
      .filter(Boolean)
      .join(' — ');
    if (plain.toLowerCase().includes(qLower)) {
      pushHit({
        id: `note_${note.id}`,
        kind: 'note',
        groupId: 'notes_group',
        groupTitle: 'Typed Notes Page',
        noteId: note.id,
        documentId: note.documentId,
        pageNumber: note.pageNumber,
        matchLabel: note.tags.length > 0 ? note.tags.join(', ') : 'Note',
        snippet: buildSnippet(plain, q),
      });
    }
  }

  if (params.preparedPoints) {
    const ppText = stripHtmlToText(params.preparedPoints.htmlContent);
    if (ppText.toLowerCase().includes(qLower)) {
      pushHit({
        id: 'prepared_points_hit',
        kind: 'preparedPoints',
        groupId: 'prepared_points_group',
        groupTitle: 'Prepared Points (Courtroom Overlay)',
        matchLabel: 'Prepared Points',
        snippet: buildSnippet(ppText, q),
      });
    }
  }

  if (params.chronology) {
    for (const entry of params.chronology) {
      const combined = `${entry.dateText} — ${entry.eventText}`;
      if (combined.toLowerCase().includes(qLower)) {
        pushHit({
          id: `chron_${entry.id}`,
          kind: 'chronology',
          groupId: 'chronology_group',
          groupTitle: 'Chronology',
          documentId: entry.documentId,
          pageNumber: entry.pageNumber,
          matchLabel: entry.dateText || 'Event',
          snippet: buildSnippet(combined, q),
        });
      }
    }
  }

  return Array.from(groupsMap.values());
}

export function matchesPreparedPointsHotkey(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>,
  configuredHotkey: PreparedPointsHotkey
): boolean {
  // Always support Ctrl+Space as secondary shortcut per specification
  if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
    return true;
  }
  switch (configuredHotkey) {
    case 'F2':
      return e.key === 'F2' && !e.ctrlKey && !e.metaKey && !e.altKey;
    case 'F4':
      return e.key === 'F4' && !e.ctrlKey && !e.metaKey && !e.altKey;
    case 'F8':
      return e.key === 'F8' && !e.ctrlKey && !e.metaKey && !e.altKey;
    case 'Ctrl+Space':
      return (e.ctrlKey || e.metaKey) && e.code === 'Space';
    case 'Alt+P':
      return e.altKey && (e.key.toLowerCase() === 'p' || e.code === 'KeyP');
    default:
      return false;
  }
}

export function validateCaseBackupManifest(
  raw: unknown
): raw is CaseBackupManifest {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<CaseBackupManifest>;
  if (candidate.formatVersion !== 1) return false;
  if (!candidate.caseRecord || typeof candidate.caseRecord.id !== 'string') {
    return false;
  }
  if (!Array.isArray(candidate.sections)) return false;
  if (!Array.isArray(candidate.documents)) return false;
  if (!Array.isArray(candidate.notes)) return false;
  if (!Array.isArray(candidate.chronology)) return false;
  return true;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
