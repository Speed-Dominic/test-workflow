import { GoogleGenAI, Type } from '@google/genai';
import type { CaseDocument } from '../types';

export interface SupportingDocSuggestion {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  relevanceSummary: string;
}

export interface ContradictionFinding {
  topic: string;
  docAPoint: string;
  docBPoint: string;
  severity: 'High' | 'Medium';
}

export interface OcrPageResult {
  pageNumber: number;
  text: string;
}

function createClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error(
      'Please enter your Gemini API key in Settings before running AI analysis.'
    );
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

function summarizeDocPages(doc: CaseDocument, maxChars = 12000): string {
  const pages = Object.keys(doc.extractedTextByPage || {})
    .map(Number)
    .sort((a, b) => a - b);
  let out = `=== DOCUMENT: ${doc.title} (id: ${doc.id}) ===\n`;
  for (const p of pages) {
    const txt = (doc.extractedTextByPage[p] || '').trim();
    if (!txt) continue;
    const chunk = `[Page ${p}]: ${txt}\n`;
    if (out.length + chunk.length > maxChars) break;
    out += chunk;
  }
  return out;
}

export async function suggestSupportingDocuments(
  apiKey: string,
  selectedPassage: string,
  sourceDocumentTitle: string,
  otherDocuments: CaseDocument[]
): Promise<SupportingDocSuggestion[]> {
  const ai = createClient(apiKey);
  const corpus = otherDocuments
    .map((d) => summarizeDocPages(d, 7000))
    .join('\n\n');

  if (!corpus.trim()) {
    throw new Error(
      'No searchable text found in other case documents. Run OCR on scanned PDFs first if needed.'
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Selected passage from "${sourceDocumentTitle}":\n"""\n${selectedPassage}\n"""\n\nOther documents in the case file:\n${corpus}\n\nIdentify up to 5 specific document pages from the other documents that corroborate, contradict, or directly relate to the selected passage. Only cite documentId and pageNumber present in the text above.`,
    config: {
      systemInstruction:
        'You are a meticulous legal research assistant assisting an advocate. Support both English and Hindi (Devanagari). Return strictly accurate citations.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            documentId: { type: Type.STRING },
            documentTitle: { type: Type.STRING },
            pageNumber: { type: Type.INTEGER },
            relevanceSummary: { type: Type.STRING },
          },
          required: [
            'documentId',
            'documentTitle',
            'pageNumber',
            'relevanceSummary',
          ],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim());
  return Array.isArray(parsed) ? parsed : [];
}

export async function findContradictionsBetweenDocs(
  apiKey: string,
  docA: CaseDocument,
  docB: CaseDocument
): Promise<ContradictionFinding[]> {
  const ai = createClient(apiKey);
  const textA = summarizeDocPages(docA, 15000);
  const textB = summarizeDocPages(docB, 15000);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Compare these two legal case documents carefully and list all mismatches in dates, quantities, names, service claims, or factual assertions.\n\nDocument A:\n${textA}\n\nDocument B:\n${textB}`,
    config: {
      systemInstruction:
        'You are an experienced litigation junior analyzing two case documents for contradictions in dates, facts, or admissions. Support English and Hindi (Devanagari). Include page numbers where available.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            docAPoint: { type: Type.STRING },
            docBPoint: { type: Type.STRING },
            severity: { type: Type.STRING },
          },
          required: ['topic', 'docAPoint', 'docBPoint', 'severity'],
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '[]').trim());
  return Array.isArray(parsed) ? parsed : [];
}

export async function runHindiEnglishOcr(
  apiKey: string,
  pageImages: Array<{ pageNumber: number; mimeType: string; base64: string }>
): Promise<OcrPageResult[]> {
  const ai = createClient(apiKey);
  const results: OcrPageResult[] = [];

  for (const img of pageImages) {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64,
            },
          },
          {
            text: 'Transcribe all text visible on this legal document page verbatim. Preserve both Hindi (Devanagari Unicode) and English accurately, including dates, numbers, and headings. Return plain text only without commentary.',
          },
        ],
      },
    });
    results.push({
      pageNumber: img.pageNumber,
      text: (response.text ?? '').trim(),
    });
  }

  return results;
}
