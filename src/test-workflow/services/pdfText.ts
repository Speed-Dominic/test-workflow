import { pdfjs } from 'react-pdf';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractPdfTextByPage(buffer: ArrayBuffer): Promise<{
  pageCount: number;
  extractedTextByPage: Record<number, string>;
}> {
  const copy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjs.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const extractedTextByPage: Record<number, string> = {};

  for (let p = 1; p <= pageCount; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const strings: string[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string') {
        strings.push(item.str);
      }
    }
    extractedTextByPage[p] = strings.join(' ').replace(/\s+/g, ' ').trim();
  }

  await pdf.cleanup();
  await loadingTask.destroy();
  return { pageCount, extractedTextByPage };
}

export async function renderPdfPagesToBase64Images(
  buffer: ArrayBuffer,
  pageNumbers: number[],
  scale = 1.75
): Promise<Array<{ pageNumber: number; mimeType: string; base64: string }>> {
  const copy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjs.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const results: Array<{
    pageNumber: number;
    mimeType: string;
    base64: string;
  }> = [];

  for (const pageNum of pageNumbers) {
    if (pageNum < 1 || pageNum > pdf.numPages) continue;
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] ?? '';
    if (base64) {
      results.push({
        pageNumber: pageNum,
        mimeType: 'image/png',
        base64,
      });
    }
  }

  await pdf.cleanup();
  await loadingTask.destroy();
  return results;
}
