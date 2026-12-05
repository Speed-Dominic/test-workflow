import JSZip from 'jszip';
import type { CaseBackupManifest } from '../types';
import { createId, validateCaseBackupManifest } from '../utils/logic';
import {
  getDocumentBlob,
  loadCaseBundle,
  restoreFullCaseBundle,
} from './indexedDb';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function exportCaseAsZip(caseId: string): Promise<{
  blob: Blob;
  fileName: string;
}> {
  const bundle = await loadCaseBundle(caseId);
  if (!bundle) throw new Error('Case not found');

  const zip = new JSZip();
  const manifest: CaseBackupManifest = {
    formatVersion: 1,
    exportedAt: Date.now(),
    caseRecord: bundle.caseRecord,
    sections: bundle.sections,
    documents: bundle.documents,
    notes: bundle.notes,
    preparedPoints: bundle.preparedPoints,
    chronology: bundle.chronology,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  const pdfFolder = zip.folder('pdfs');

  for (const doc of bundle.documents) {
    const raw = await getDocumentBlob(doc.id);
    if (raw && pdfFolder) {
      pdfFolder.file(`${doc.id}.pdf`, raw);
    }
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeName = bundle.caseRecord.name
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
    .slice(0, 48);
  return {
    blob,
    fileName: `${safeName || 'case'}_backup.zip`,
  };
}

export async function exportCaseAsJson(caseId: string): Promise<{
  blob: Blob;
  fileName: string;
}> {
  const bundle = await loadCaseBundle(caseId);
  if (!bundle) throw new Error('Case not found');

  const documentBlobsBase64: Record<string, string> = {};
  for (const doc of bundle.documents) {
    const raw = await getDocumentBlob(doc.id);
    if (raw) {
      documentBlobsBase64[doc.id] = arrayBufferToBase64(raw);
    }
  }

  const manifest: CaseBackupManifest = {
    formatVersion: 1,
    exportedAt: Date.now(),
    caseRecord: bundle.caseRecord,
    sections: bundle.sections,
    documents: bundle.documents,
    notes: bundle.notes,
    preparedPoints: bundle.preparedPoints,
    chronology: bundle.chronology,
    documentBlobsBase64,
  };

  const blob = new Blob([JSON.stringify(manifest, null, 2)], {
    type: 'application/json',
  });
  const safeName = bundle.caseRecord.name
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, '_')
    .slice(0, 48);
  return {
    blob,
    fileName: `${safeName || 'case'}_backup.json`,
  };
}

export async function importCaseBackupFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  let manifestRaw: unknown;
  const blobsByOldDocId: Record<string, ArrayBuffer> = {};

  if (lower.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) {
      throw new Error('Invalid ZIP backup: manifest.json is missing.');
    }
    manifestRaw = JSON.parse(await manifestFile.async('string'));
    const pdfs = zip.folder('pdfs');
    if (pdfs) {
      const entries: Array<{ path: string; file: JSZip.JSZipObject }> = [];
      pdfs.forEach((relPath, zipObj) => {
        if (!zipObj.dir && relPath.endsWith('.pdf')) {
          entries.push({ path: relPath, file: zipObj });
        }
      });
      for (const entry of entries) {
        const docId = entry.path.replace(/\.pdf$/i, '');
        blobsByOldDocId[docId] = await entry.file.async('arraybuffer');
      }
    }
  } else {
    manifestRaw = JSON.parse(await file.text());
    const maybe = manifestRaw as CaseBackupManifest;
    if (maybe?.documentBlobsBase64) {
      for (const [docId, b64] of Object.entries(maybe.documentBlobsBase64)) {
        blobsByOldDocId[docId] = base64ToArrayBuffer(b64);
      }
    }
  }

  if (!validateCaseBackupManifest(manifestRaw)) {
    throw new Error('Backup file format is invalid or unsupported.');
  }

  // Assign fresh IDs so importing a backup never overwrites an existing copy silently
  const newCaseId = createId('case');
  const sectionIdMap = new Map<string, string>();
  const docIdMap = new Map<string, string>();

  const sections = manifestRaw.sections.map((s) => {
    const newId = createId('sec');
    sectionIdMap.set(s.id, newId);
    return { ...s, id: newId, caseId: newCaseId };
  });

  const newBlobs: Record<string, ArrayBuffer> = {};
  const documents = manifestRaw.documents.map((d) => {
    const newId = createId('doc');
    docIdMap.set(d.id, newId);
    if (blobsByOldDocId[d.id]) {
      newBlobs[newId] = blobsByOldDocId[d.id];
    }
    return {
      ...d,
      id: newId,
      caseId: newCaseId,
      sectionId: sectionIdMap.get(d.sectionId) ?? sections[0]?.id ?? '',
    };
  });

  const notes = manifestRaw.notes.map((n) => ({
    ...n,
    id: createId('note'),
    caseId: newCaseId,
    documentId: n.documentId ? docIdMap.get(n.documentId) : undefined,
  }));

  const chronology = manifestRaw.chronology.map((c) => ({
    ...c,
    id: createId('chr'),
    caseId: newCaseId,
    documentId: c.documentId ? docIdMap.get(c.documentId) : undefined,
  }));

  const now = Date.now();
  await restoreFullCaseBundle(
    {
      caseRecord: {
        ...manifestRaw.caseRecord,
        id: newCaseId,
        updatedAt: now,
      },
      sections,
      documents,
      notes,
      preparedPoints: {
        ...(manifestRaw.preparedPoints ?? {
          caseId: newCaseId,
          htmlContent: '',
          fontSize: 18,
          updatedAt: now,
        }),
        caseId: newCaseId,
      },
      chronology,
    },
    newBlobs
  );

  return newCaseId;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
