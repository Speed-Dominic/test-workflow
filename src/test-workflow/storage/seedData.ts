import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type {
  CaseDocument,
  CaseNote,
  CaseRecord,
  ChronologyEntry,
  PreparedPointsRecord,
} from '../types';
import { createDefaultSections, createId } from '../utils/logic';
import { extractPdfTextByPage } from '../services/pdfText';
import {
  hasSeededInitialData,
  listCases,
  markSeededInitialData,
  restoreFullCaseBundle,
} from './indexedDb';

async function buildTextPdf(
  title: string,
  pages: Array<{ heading: string; lines: string[] }>
): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 0; i < pages.length; i += 1) {
    const page = doc.addPage([595.28, 841.89]); // A4
    const { height, width } = page.getSize();
    const spec = pages[i];

    // Header rule
    page.drawText(title, {
      x: 56,
      y: height - 48,
      size: 9,
      font: regularFont,
      color: rgb(0.4, 0.45, 0.52),
    });
    page.drawText(`Page ${i + 1} of ${pages.length}`, {
      x: width - 115,
      y: height - 48,
      size: 9,
      font: regularFont,
      color: rgb(0.4, 0.45, 0.52),
    });

    page.drawText(spec.heading, {
      x: 56,
      y: height - 82,
      size: 13.5,
      font: boldFont,
      color: rgb(0.08, 0.11, 0.17),
    });

    let cursorY = height - 114;
    for (const line of spec.lines) {
      if (line === '') {
        cursorY -= 12;
        continue;
      }
      const wrapped = wrapText(line, 76);
      for (const wLine of wrapped) {
        if (cursorY < 60) break;
        page.drawText(wLine, {
          x: 56,
          y: cursorY,
          size: 10.5,
          font: regularFont,
          color: rgb(0.14, 0.18, 0.24),
        });
        cursorY -= 17;
      }
      cursorY -= 5;
    }
  }

  const bytes = await doc.save();
  return new Uint8Array(bytes).buffer;
}

async function buildScannedHindiEnglishPdf(): Promise<ArrayBuffer> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1320;
  const ctx = canvas.getContext('2d');
  const doc = await PDFDocument.create();

  if (ctx) {
    ctx.fillStyle = '#fdfcf8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px "Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ANNEXURE P-2: OFFICE MEMORANDUM / कार्यालय ज्ञापन', 82, 118);

    ctx.font = '20px "Noto Sans Devanagari", "Public Sans", sans-serif';
    const lines = [
      'कार्यालय उप-जिलाधिकारी, लखनऊ (राजस्व अनुभाग)',
      'पत्र संख्या: 412/रा-अनु/2024   दिनांक: 11.01.2024',
      '',
      'विषय: ग्राम मल्हौर की भूमि गाटा संख्या 184/2 के स्थलीय निरीक्षण के संबंध में।',
      '',
      '1. लेखपाल की आख्या दिनांक 08.01.2024 के अनुसार मौके पर निर्माण कार्य',
      '   स्वीकृत मानचित्र के अनुरूप पाया गया है तथा कोई अतिक्रमण नहीं है।',
      '2. प्रार्थी श्री राजेश्वर प्रसाद को दिनांक 14.02.2024 से पूर्व कोई कारण बताओ',
      '   नोटिस तामील नहीं कराया गया था।',
      '',
      'Certified True Copy (Scanned Extract for OCR Verification)',
      'Inspection Memo No. 412 dated 11.01.2024 confirms no encroachment',
      'on Plot No. 184/2 and records that no show-cause notice was served',
      'prior to 14.02.2024.',
    ];

    let y = 188;
    for (const line of lines) {
      ctx.fillText(line, 82, y);
      y += line === '' ? 24 : 42;
    }

    const dataUrl = canvas.toDataURL('image/png');
    const pngBytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) =>
      c.charCodeAt(0)
    );
    const pngImg = await doc.embedPng(pngBytes);
    const page = doc.addPage([595.28, 841.89]);
    page.drawImage(pngImg, {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });
  } else {
    doc.addPage([595.28, 841.89]);
  }

  const bytes = await doc.save();
  return new Uint8Array(bytes).buffer;
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) out.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) out.push(current);
  return out;
}

export async function ensureSampleCaseSeeded(): Promise<void> {
  if (hasSeededInitialData()) return;
  const existing = await listCases();
  if (existing.length > 0) {
    markSeededInitialData();
    return;
  }

  const now = Date.now();
  const caseId = createId('case');
  const caseRecord: CaseRecord = {
    id: caseId,
    name: 'Rajeshwar Prasad vs. State of U.P. & Ors.',
    caseNumber: 'W.P.(C) 4821/2025',
    court: 'High Court of Judicature at Allahabad (Lucknow Bench)',
    parties: 'Rajeshwar Prasad (Petitioner) v. State of U.P. & District Magistrate (Respondents)',
    createdAt: now - 86400000 * 3,
    updatedAt: now - 3600000,
  };

  const sections = createDefaultSections(caseId);
  const secByName = (name: string) =>
    sections.find((s) => s.name === name)?.id ?? sections[0].id;

  const [petitionPdf, annexP1Pdf, annexP2Pdf, annexP4Pdf, orderPdf] =
    await Promise.all([
      buildTextPdf('W.P.(C) 4821/2025 — Writ Petition', [
        {
          heading: 'IN THE HIGH COURT OF JUDICATURE AT ALLAHABAD',
          lines: [
            'WRIT PETITION (CIVIL) NO. 4821 OF 2025',
            'Rajeshwar Prasad ... Petitioner vs. State of Uttar Pradesh & Ors. ... Respondents',
            '',
            '1. That the Petitioner is the recorded bhumidhar in possession of Plot No. 184/2, Village Malhaur, Tehsil Sadar, District Lucknow, having constructed residential premises pursuant to Sanctioned Plan No. LDA/2021/894.',
            '2. That on 14.02.2024, Respondent No. 3 issued an ex-parte demolition order alleging unauthorized construction without serving any prior Show-Cause Notice under Section 27(1) of the U.P. Urban Planning and Development Act, 1973.',
            '3. That Respondent No. 3 falsely asserts in Paragraph 4 of the impugned order that a field inspection on 11.01.2024 found an encroachment of 45 sq. meters.',
          ],
        },
        {
          heading: 'GROUNDS OF CHALLENGE',
          lines: [
            'A. Because the impugned order dated 14.02.2024 is violative of the principles of natural justice, as no Show-Cause Notice was ever served upon the Petitioner prior to passing the order.',
            'B. Because the contemporaneous Inspection Memo No. 412 dated 11.01.2024 prepared by the Sub-Divisional Magistrate expressly records that the construction conforms to the sanctioned plan and there is zero encroachment.',
            'C. Because the Respondent cannot rely on an unsigned dispatch entry dated 19.02.2024 (five days after the impugned order) to claim service of prior notice.',
            '',
            'PRAYER: Issue a Writ of Certiorari quashing the impugned order dated 14.02.2024 (Annexure P-1).',
          ],
        },
      ]),
      buildTextPdf('Annexure P-1 — Impugned Demolition Order', [
        {
          heading: 'ANNEXURE P-1: IMPUGNED ORDER DATED 14.02.2024',
          lines: [
            'Office of the Prescribed Authority, Development Sector, Lucknow',
            'Order No.: PA/2024/119   Date: 14.02.2024',
            '',
            'Whereas it has been reported by the Junior Engineer vide Inspection Note dated 11.01.2024 that Sri Rajeshwar Prasad has raised unauthorized structure encroaching 45 sq. meters on Plot No. 184/2.',
            'And whereas a Show-Cause Notice was duly dispatched to the noticee on 20.01.2024, and no reply was received within the stipulated period of 15 days.',
            'Therefore, in exercise of powers under Section 27(1) of the Act, the structure is ordered to be demolished within 10 days.',
          ],
        },
      ]),
      buildScannedHindiEnglishPdf(),
      buildTextPdf('Annexure P-4 — Dispatch Register & RTI Reply', [
        {
          heading: 'ANNEXURE P-4: RTI REPLY ON NOTICE DISPATCH',
          lines: [
            'Public Information Officer, Office of Prescribed Authority, Lucknow',
            'Reply Memo No. RTI/2024/88   Date: 04.04.2024',
            '',
            'Point 1: Certified copy of Dispatch Register for January–February 2024.',
            'Serial No. 704: Notice addressed to Sri Rajeshwar Prasad, Plot No. 184/2.',
            'Actual Date of Postal Dispatch: 19.02.2024 (Registered Post No. RU881204IN).',
          ],
        },
        {
          heading: 'PAGE 2 — VERIFICATION ENDORSEMENT',
          lines: [
            'Note by Dispatch Clerk: No notice to Sri Rajeshwar Prasad was entered in the Dispatch Register between 01.01.2024 and 18.02.2024.',
            'The postal receipt bearing tracking number RU881204IN was booked at Gomti Nagar Post Office on 19.02.2024 at 14:32 hrs.',
            'This establishes that the alleged notice was dispatched five days after the demolition order dated 14.02.2024.',
          ],
        },
      ]),
      buildTextPdf('Order Sheet — 18.03.2025', [
        {
          heading: 'HIGH COURT ORDER DATED 18.03.2025',
          lines: [
            'Hon. Justice A.K. Verma',
            'Heard learned counsel for the Petitioner and learned Standing Counsel.',
            'Learned counsel for the Petitioner has drawn attention to Annexure P-4 (page 2) indicating that the show-cause notice was dispatched only on 19.02.2024, subsequent to the impugned order dated 14.02.2024.',
            'Status quo as existing today shall be maintained till the next date of listing. Counter affidavit be filed within three weeks.',
          ],
        },
      ]),
    ]);

  const docEntries: Array<{
    id: string;
    sectionId: string;
    title: string;
    fileName: string;
    order: number;
    buffer: ArrayBuffer;
  }> = [
    {
      id: createId('doc'),
      sectionId: secByName('Petition'),
      title: 'Writ Petition',
      fileName: 'writ_petition_4821_2025.pdf',
      order: 0,
      buffer: petitionPdf,
    },
    {
      id: createId('doc'),
      sectionId: secByName('Annexures'),
      title: 'Annexure P-1 (Impugned Order)',
      fileName: 'annexure_p1_impugned_order.pdf',
      order: 0,
      buffer: annexP1Pdf,
    },
    {
      id: createId('doc'),
      sectionId: secByName('Annexures'),
      title: 'Annexure P-2 (SDM Hindi Inspection Memo)',
      fileName: 'annexure_p2_hindi_memo.pdf',
      order: 1,
      buffer: annexP2Pdf,
    },
    {
      id: createId('doc'),
      sectionId: secByName('Annexures'),
      title: 'Annexure P-4 (RTI Dispatch Register)',
      fileName: 'annexure_p4_dispatch_rti.pdf',
      order: 2,
      buffer: annexP4Pdf,
    },
    {
      id: createId('doc'),
      sectionId: secByName('Orders'),
      title: 'Interim Stay Order (18.03.2025)',
      fileName: 'order_18_03_2025.pdf',
      order: 0,
      buffer: orderPdf,
    },
  ];

  const blobsByDocId: Record<string, ArrayBuffer> = {};
  const documents: CaseDocument[] = await Promise.all(
    docEntries.map(async (item) => {
      let pageCount = 1;
      let extractedTextByPage: Record<number, string> = {};
      try {
        const parsed = await extractPdfTextByPage(item.buffer);
        pageCount = parsed.pageCount;
        extractedTextByPage = parsed.extractedTextByPage;
      } catch {
        pageCount = 1;
        extractedTextByPage = { 1: '' };
      }
      blobsByDocId[item.id] = item.buffer;
      return {
        id: item.id,
        caseId,
        sectionId: item.sectionId,
        title: item.title,
        fileName: item.fileName,
        order: item.order,
        pageCount,
        fileSize: item.buffer.byteLength,
        extractedTextByPage,
        createdAt: now,
      };
    })
  );

  const petDoc = documents[0];
  const p1Doc = documents[1];
  const p4Doc = documents[3];

  const notes: CaseNote[] = [
    {
      id: createId('note'),
      caseId,
      htmlContent:
        '<h3>Fatal Contradiction on Prior Notice Service</h3><p>Impugned order claims Show-Cause Notice was dispatched on <b>20.01.2024</b>, whereas RTI Dispatch Register explicitly confirms postal dispatch occurred on <b>19.02.2024</b> — five days after the demolition order.</p>',
      excerptText:
        'No notice to Sri Rajeshwar Prasad was entered in the Dispatch Register between 01.01.2024 and 18.02.2024. The postal receipt bearing tracking number RU881204IN was booked at Gomti Nagar Post Office on 19.02.2024.',
      tags: ['Contradiction', 'Admission'],
      highlightColor: 'rose',
      documentId: p4Doc.id,
      documentTitle: 'Annexure P-4 (RTI Dispatch Register)',
      pageNumber: 2,
      createdAt: now - 500000,
      updatedAt: now - 400000,
    },
    {
      id: createId('note'),
      caseId,
      htmlContent:
        '<p><b>मुख्य तर्क (हिन्दी नोट):</b> उप-जिलाधिकारी की आख्या दिनांक 11.01.2024 में कोई अतिक्रमण नहीं पाया गया। अतः धारा 27(1) के अंतर्गत पारित आदेश निराधार है।</p>',
      excerptText:
        'Because the contemporaneous Inspection Memo No. 412 dated 11.01.2024 prepared by the Sub-Divisional Magistrate expressly records that the construction conforms to the sanctioned plan.',
      tags: ['Argument', 'Fact'],
      highlightColor: 'yellow',
      documentId: petDoc.id,
      documentTitle: 'Writ Petition',
      pageNumber: 2,
      createdAt: now - 700000,
      updatedAt: now - 650000,
    },
    {
      id: createId('note'),
      caseId,
      htmlContent:
        '<p>Impugned order relies solely on an unproduced Junior Engineer note of 11.01.2024 claiming 45 sq. m encroachment.</p>',
      tags: ['Issue'],
      highlightColor: 'blue',
      documentId: p1Doc.id,
      documentTitle: 'Annexure P-1 (Impugned Order)',
      pageNumber: 1,
      createdAt: now - 900000,
      updatedAt: now - 850000,
    },
  ];

  const chronology: ChronologyEntry[] = [
    {
      id: createId('chr'),
      caseId,
      dateText: '11.01.2024',
      eventText: 'SDM Inspection Memo No. 412 confirms zero encroachment on Plot 184/2',
      documentId: petDoc.id,
      documentTitle: 'Writ Petition',
      pageNumber: 2,
      createdAt: now - 300,
    },
    {
      id: createId('chr'),
      caseId,
      dateText: '14.02.2024',
      eventText: 'Impugned Demolition Order PA/2024/119 passed ex-parte',
      documentId: p1Doc.id,
      documentTitle: 'Annexure P-1 (Impugned Order)',
      pageNumber: 1,
      createdAt: now - 200,
    },
    {
      id: createId('chr'),
      caseId,
      dateText: '19.02.2024',
      eventText: 'Actual postal dispatch of Show-Cause Notice (RU881204IN) — 5 days post order',
      documentId: p4Doc.id,
      documentTitle: 'Annexure P-4 (RTI Dispatch Register)',
      pageNumber: 2,
      createdAt: now - 100,
    },
    {
      id: createId('chr'),
      caseId,
      dateText: '18.03.2025',
      eventText: 'High Court grants interim status quo order',
      documentId: documents[4].id,
      documentTitle: 'Interim Stay Order (18.03.2025)',
      pageNumber: 1,
      createdAt: now - 50,
    },
  ];

  const preparedPoints: PreparedPointsRecord = {
    caseId,
    fontSize: 20,
    updatedAt: now,
    htmlContent: `<h2>Opening Submissions — W.P.(C) 4821/2025</h2>
<ul>
  <li><b>1. Violation of Natural Justice (Zero Prior Notice):</b> Impugned order is dated <b>14.02.2024</b> (Annexure P-1, p. 1). Yet the Respondent's own RTI Reply (<b>Annexure P-4, p. 2</b>) proves the Show-Cause Notice was posted only on <b>19.02.2024</b> via Registered Post RU881204IN.</li>
  <li><b>2. Factual Contradiction on Encroachment:</b> SDM Inspection Memo No. 412 dated <b>11.01.2024</b> (Annexure P-2) explicitly records construction conforms to sanctioned plan — <i>कोई अतिक्रमण नहीं है</i>.</li>
  <li><b>3. Relief Sought:</b> Confirm interim order dated 18.03.2025 and quash Order PA/2024/119.</li>
</ul>`,
  };

  await restoreFullCaseBundle(
    {
      caseRecord,
      sections,
      documents,
      notes,
      preparedPoints,
      chronology,
    },
    blobsByDocId
  );
  markSeededInitialData();
}
