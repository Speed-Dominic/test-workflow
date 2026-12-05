import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSections,
  filterNotes,
  formatSourceChip,
  matchesPreparedPointsHotkey,
  parseChronologyDate,
  reorderDocuments,
  reorderSections,
  runGlobalSearch,
  sortChronologyEntries,
  stripHtmlToText,
  validateCaseBackupManifest,
} from './logic';
import type { CaseDocument, CaseNote, ChronologyEntry } from '../types';

test('createDefaultSections generates the seven expected legal file sections in order', () => {
  const sections = createDefaultSections('case_1');
  assert.equal(sections.length, 7);
  assert.deepEqual(
    sections.map((s) => s.name),
    ['Index', 'Chronology', 'Petition', 'Annexures', 'Orders', 'Judgments', 'Other']
  );
  assert.deepEqual(
    sections.map((s) => s.order),
    [0, 1, 2, 3, 4, 5, 6]
  );
});

test('reorderDocuments moves a document within and across sections cleanly', () => {
  const docs: CaseDocument[] = [
    {
      id: 'd1',
      caseId: 'c1',
      sectionId: 's1',
      title: 'Annexure P-1',
      fileName: 'p1.pdf',
      order: 0,
      pageCount: 2,
      fileSize: 100,
      extractedTextByPage: {},
      createdAt: 1,
    },
    {
      id: 'd2',
      caseId: 'c1',
      sectionId: 's1',
      title: 'Annexure P-2',
      fileName: 'p2.pdf',
      order: 1,
      pageCount: 3,
      fileSize: 200,
      extractedTextByPage: {},
      createdAt: 2,
    },
    {
      id: 'd3',
      caseId: 'c1',
      sectionId: 's2',
      title: 'Order dated 10.02.2025',
      fileName: 'ord.pdf',
      order: 0,
      pageCount: 1,
      fileSize: 50,
      extractedTextByPage: {},
      createdAt: 3,
    },
  ];

  // Move d2 before d1 in same section
  const within = reorderDocuments(docs, 'd2', 's1', 'd1');
  const s1Within = within.filter((d) => d.sectionId === 's1').sort((a, b) => a.order - b.order);
  assert.deepEqual(s1Within.map((d) => d.id), ['d2', 'd1']);

  // Move d1 into s2 before d3
  const across = reorderDocuments(within, 'd1', 's2', 'd3');
  const s2Across = across.filter((d) => d.sectionId === 's2').sort((a, b) => a.order - b.order);
  assert.deepEqual(s2Across.map((d) => d.id), ['d1', 'd3']);
});

test('reorderSections updates section order indices', () => {
  const sections = createDefaultSections('c1');
  const reordered = reorderSections(sections, sections[3].id, sections[1].id);
  const sorted = [...reordered].sort((a, b) => a.order - b.order);
  assert.equal(sorted[1].name, 'Annexures');
});

test('parseChronologyDate and sortChronologyEntries handle DD.MM.YYYY, ISO, and text dates', () => {
  assert.ok(parseChronologyDate('14.02.2024') < parseChronologyDate('01.03.2024'));
  assert.ok(parseChronologyDate('2024-01-10') < parseChronologyDate('14/02/2024'));

  const entries: ChronologyEntry[] = [
    { id: 'e1', caseId: 'c1', dateText: '15.08.2024', eventText: 'Reply filed', createdAt: 1 },
    { id: 'e2', caseId: 'c1', dateText: '02.01.2024', eventText: 'Notice issued', createdAt: 2 },
    { id: 'e3', caseId: 'c1', dateText: '2024-05-10', eventText: 'Inspection report', createdAt: 3 },
  ];

  const asc = sortChronologyEntries(entries, 'asc');
  assert.deepEqual(asc.map((e) => e.id), ['e2', 'e3', 'e1']);

  const desc = sortChronologyEntries(entries, 'desc');
  assert.deepEqual(desc.map((e) => e.id), ['e1', 'e3', 'e2']);
});

test('filterNotes filters accurately by tag and Hindi/English text', () => {
  const notes: CaseNote[] = [
    {
      id: 'n1',
      caseId: 'c1',
      htmlContent: '<p>Witness admitted signature on <b>12.04.2024</b></p>',
      tags: ['Admission'],
      highlightColor: 'yellow',
      documentId: 'd1',
      documentTitle: 'Annexure P-4',
      pageNumber: 3,
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'n2',
      caseId: 'c1',
      htmlContent: '<p>प्रथम सूचना रिपोर्ट में समय का विरोधाभास है।</p>',
      tags: ['Contradiction'],
      highlightColor: 'rose',
      documentId: 'd2',
      documentTitle: 'Petition',
      pageNumber: 7,
      createdAt: 2,
      updatedAt: 2,
    },
  ];

  assert.equal(filterNotes(notes, '', 'All').length, 2);
  assert.deepEqual(filterNotes(notes, '', 'Contradiction').map((n) => n.id), ['n2']);
  assert.deepEqual(filterNotes(notes, 'विरोधाभास', 'All').map((n) => n.id), ['n2']);
  assert.deepEqual(filterNotes(notes, 'signature', 'Admission').map((n) => n.id), ['n1']);
});

test('runGlobalSearch groups matches by document and preserves exact page numbers', () => {
  const docs: CaseDocument[] = [
    {
      id: 'doc_pet',
      caseId: 'c1',
      sectionId: 's1',
      title: 'Writ Petition',
      fileName: 'petition.pdf',
      order: 0,
      pageCount: 2,
      fileSize: 100,
      extractedTextByPage: {
        1: 'The petitioner challenges the termination order dated 12.04.2024.',
        2: 'No prior show-cause notice was served before termination.',
      },
      createdAt: 1,
    },
    {
      id: 'doc_p4',
      caseId: 'c1',
      sectionId: 's2',
      title: 'Annexure P-4',
      fileName: 'p4.pdf',
      order: 0,
      pageCount: 1,
      fileSize: 100,
      extractedTextByPage: {
        1: 'Inspection memo confirming termination notice dispatch register.',
      },
      createdAt: 2,
    },
  ];

  const groups = runGlobalSearch({
    query: 'termination',
    documents: docs,
    notes: [],
  });

  assert.equal(groups.length, 2);
  assert.equal(groups[0].groupTitle, 'Writ Petition');
  assert.equal(groups[0].hits.length, 2);
  assert.equal(groups[0].hits[1].pageNumber, 2);
  assert.equal(groups[1].groupTitle, 'Annexure P-4');
});

test('formatSourceChip, stripHtmlToText, hotkey matching, and backup validation work reliably', () => {
  assert.equal(formatSourceChip('Annexure P-4', 3), 'Annexure P-4, p. 3');
  assert.equal(formatSourceChip(undefined, 3), null);
  assert.equal(stripHtmlToText('<h2>Heading</h2><p>Line &amp; text</p>'), 'Heading\nLine & text');

  assert.equal(
    matchesPreparedPointsHotkey(
      { key: 'F2', code: 'F2', ctrlKey: false, metaKey: false, altKey: false },
      'F2'
    ),
    true
  );
  assert.equal(
    matchesPreparedPointsHotkey(
      { key: ' ', code: 'Space', ctrlKey: true, metaKey: false, altKey: false },
      'F2'
    ),
    true
  );

  assert.equal(
    validateCaseBackupManifest({
      formatVersion: 1,
      exportedAt: Date.now(),
      caseRecord: {
        id: 'c1',
        name: 'Test',
        caseNumber: '1/2025',
        court: 'HC',
        parties: 'A vs B',
        createdAt: 1,
        updatedAt: 1,
      },
      sections: [],
      documents: [],
      notes: [],
      preparedPoints: { caseId: 'c1', htmlContent: '', fontSize: 18, updatedAt: 1 },
      chronology: [],
    }),
    true
  );
  assert.equal(validateCaseBackupManifest({ invalid: true }), false);
});
