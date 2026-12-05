import type {
  CaseDocument,
  CaseNote,
  CaseRecord,
  CaseSection,
  ChronologyEntry,
  PaneSplitSizes,
  PreparedPointsRecord,
  WorkspaceSettings,
} from '../types';

const DB_NAME = 'test_workflow_db';
const DB_VERSION = 1;

const SETTINGS_KEY = 'test_workflow_settings_v1';
const SPLITS_KEY = 'test_workflow_splits_v1';
const SEEDED_KEY = 'test_workflow_seeded_v1';

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  theme: 'light',
  preparedPointsHotkey: 'F2',
  geminiApiKey: '',
};

export const DEFAULT_SPLITS: PaneSplitSizes = {
  notesLeftPct: 21,
  notesRightPct: 33,
  compareLeftPct: 50,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('cases')) {
        db.createObjectStore('cases', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sections')) {
        const s = db.createObjectStore('sections', { keyPath: 'id' });
        s.createIndex('by_caseId', 'caseId', { unique: false });
      }
      if (!db.objectStoreNames.contains('documents')) {
        const d = db.createObjectStore('documents', { keyPath: 'id' });
        d.createIndex('by_caseId', 'caseId', { unique: false });
      }
      if (!db.objectStoreNames.contains('documentBlobs')) {
        db.createObjectStore('documentBlobs', { keyPath: 'documentId' });
      }
      if (!db.objectStoreNames.contains('notes')) {
        const n = db.createObjectStore('notes', { keyPath: 'id' });
        n.createIndex('by_caseId', 'caseId', { unique: false });
      }
      if (!db.objectStoreNames.contains('preparedPoints')) {
        db.createObjectStore('preparedPoints', { keyPath: 'caseId' });
      }
      if (!db.objectStoreNames.contains('chronology')) {
        const c = db.createObjectStore('chronology', { keyPath: 'id' });
        c.createIndex('by_caseId', 'caseId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.abort);
  });
}

export async function listCases(): Promise<CaseRecord[]> {
  const db = await openDb();
  try {
    const tx = db.transaction('cases', 'readonly');
    const items = await idbReq(tx.objectStore('cases').getAll());
    return (items as CaseRecord[]).sort((a, b) => b.updatedAt - a.updatedAt);
  } finally {
    db.close();
  }
}

export async function saveCase(record: CaseRecord): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('cases', 'readwrite');
    tx.objectStore('cases').put(record);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function deleteCaseCascade(caseId: string): Promise<void> {
  const db = await openDb();
  try {
    // Gather doc IDs first so we can delete their binary blobs too
    const readTx = db.transaction('documents', 'readonly');
    const docs = (await idbReq(
      readTx.objectStore('documents').index('by_caseId').getAll(caseId)
    )) as CaseDocument[];

    const tx = db.transaction(
      [
        'cases',
        'sections',
        'documents',
        'documentBlobs',
        'notes',
        'preparedPoints',
        'chronology',
      ],
      'readwrite'
    );

    tx.objectStore('cases').delete(caseId);
    tx.objectStore('preparedPoints').delete(caseId);

    const deleteByIndex = async (
      storeName: 'sections' | 'documents' | 'notes' | 'chronology'
    ) => {
      const store = tx.objectStore(storeName);
      const keys = await idbReq(store.index('by_caseId').getAllKeys(caseId));
      for (const k of keys) {
        store.delete(k);
      }
    };

    await Promise.all([
      deleteByIndex('sections'),
      deleteByIndex('documents'),
      deleteByIndex('notes'),
      deleteByIndex('chronology'),
    ]);

    const blobStore = tx.objectStore('documentBlobs');
    for (const d of docs) {
      blobStore.delete(d.id);
    }

    await txComplete(tx);
  } finally {
    db.close();
  }
}

export interface FullCaseBundle {
  caseRecord: CaseRecord;
  sections: CaseSection[];
  documents: CaseDocument[];
  notes: CaseNote[];
  preparedPoints: PreparedPointsRecord;
  chronology: ChronologyEntry[];
}

export async function loadCaseBundle(
  caseId: string
): Promise<FullCaseBundle | null> {
  const db = await openDb();
  try {
    const tx = db.transaction(
      [
        'cases',
        'sections',
        'documents',
        'notes',
        'preparedPoints',
        'chronology',
      ],
      'readonly'
    );

    const [caseRecord, sections, documents, notes, preparedPoints, chronology] =
      await Promise.all([
        idbReq(tx.objectStore('cases').get(caseId)) as Promise<
          CaseRecord | undefined
        >,
        idbReq(
          tx.objectStore('sections').index('by_caseId').getAll(caseId)
        ) as Promise<CaseSection[]>,
        idbReq(
          tx.objectStore('documents').index('by_caseId').getAll(caseId)
        ) as Promise<CaseDocument[]>,
        idbReq(
          tx.objectStore('notes').index('by_caseId').getAll(caseId)
        ) as Promise<CaseNote[]>,
        idbReq(tx.objectStore('preparedPoints').get(caseId)) as Promise<
          PreparedPointsRecord | undefined
        >,
        idbReq(
          tx.objectStore('chronology').index('by_caseId').getAll(caseId)
        ) as Promise<ChronologyEntry[]>,
      ]);

    if (!caseRecord) return null;

    const sortedSections = sections.sort((a, b) => a.order - b.order);
    const sectionOrderMap = new Map(sortedSections.map((s) => [s.id, s.order]));

    return {
      caseRecord,
      sections: sortedSections,
      documents: documents.sort((a, b) => {
        const sa = sectionOrderMap.get(a.sectionId) ?? 999;
        const sb = sectionOrderMap.get(b.sectionId) ?? 999;
        if (sa !== sb) return sa - sb;
        return a.order - b.order;
      }),
      notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
      preparedPoints: preparedPoints ?? {
        caseId,
        htmlContent: '',
        fontSize: 18,
        updatedAt: Date.now(),
      },
      chronology,
    };
  } finally {
    db.close();
  }
}

export async function saveSections(sections: CaseSection[]): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('sections', 'readwrite');
    const store = tx.objectStore('sections');
    for (const s of sections) {
      store.put(s);
    }
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function deleteSection(sectionId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('sections', 'readwrite');
    tx.objectStore('sections').delete(sectionId);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function saveDocumentWithBlob(
  doc: CaseDocument,
  pdfBuffer: ArrayBuffer
): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(['documents', 'documentBlobs'], 'readwrite');
    tx.objectStore('documents').put(doc);
    tx.objectStore('documentBlobs').put({
      documentId: doc.id,
      data: pdfBuffer.slice(0),
    });
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function saveDocuments(docs: CaseDocument[]): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('documents', 'readwrite');
    const store = tx.objectStore('documents');
    for (const d of docs) {
      store.put(d);
    }
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function deleteDocument(documentId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(['documents', 'documentBlobs'], 'readwrite');
    tx.objectStore('documents').delete(documentId);
    tx.objectStore('documentBlobs').delete(documentId);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function getDocumentBlob(
  documentId: string
): Promise<ArrayBuffer | null> {
  const db = await openDb();
  try {
    const tx = db.transaction('documentBlobs', 'readonly');
    const row = (await idbReq(
      tx.objectStore('documentBlobs').get(documentId)
    )) as { documentId: string; data: ArrayBuffer } | undefined;
    return row ? row.data.slice(0) : null;
  } finally {
    db.close();
  }
}

export async function saveNote(note: CaseNote): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('notes', 'readwrite');
    tx.objectStore('notes').put(note);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('notes', 'readwrite');
    tx.objectStore('notes').delete(noteId);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function savePreparedPoints(
  record: PreparedPointsRecord
): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('preparedPoints', 'readwrite');
    tx.objectStore('preparedPoints').put(record);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function saveChronologyEntry(
  entry: ChronologyEntry
): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('chronology', 'readwrite');
    tx.objectStore('chronology').put(entry);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function deleteChronologyEntry(entryId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction('chronology', 'readwrite');
    tx.objectStore('chronology').delete(entryId);
    await txComplete(tx);
  } finally {
    db.close();
  }
}

export async function restoreFullCaseBundle(
  bundle: FullCaseBundle,
  blobsByDocId: Record<string, ArrayBuffer>
): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(
      [
        'cases',
        'sections',
        'documents',
        'documentBlobs',
        'notes',
        'preparedPoints',
        'chronology',
      ],
      'readwrite'
    );

    tx.objectStore('cases').put(bundle.caseRecord);
    tx.objectStore('preparedPoints').put(bundle.preparedPoints);

    for (const s of bundle.sections) tx.objectStore('sections').put(s);
    for (const d of bundle.documents) tx.objectStore('documents').put(d);
    for (const n of bundle.notes) tx.objectStore('notes').put(n);
    for (const c of bundle.chronology) tx.objectStore('chronology').put(c);

    const blobStore = tx.objectStore('documentBlobs');
    for (const [docId, buf] of Object.entries(blobsByDocId)) {
      blobStore.put({ documentId: docId, data: buf.slice(0) });
    }

    await txComplete(tx);
  } finally {
    db.close();
  }
}

export function loadSettings(): WorkspaceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: WorkspaceSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadPaneSplits(): PaneSplitSizes {
  try {
    const raw = localStorage.getItem(SPLITS_KEY);
    if (!raw) return DEFAULT_SPLITS;
    return { ...DEFAULT_SPLITS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SPLITS;
  }
}

export function savePaneSplits(splits: PaneSplitSizes): void {
  localStorage.setItem(SPLITS_KEY, JSON.stringify(splits));
}

export function hasSeededInitialData(): boolean {
  return localStorage.getItem(SEEDED_KEY) === 'true';
}

export function markSeededInitialData(): void {
  localStorage.setItem(SEEDED_KEY, 'true');
}
