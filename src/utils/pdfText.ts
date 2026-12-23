// Extracts plain text from a PDF in the browser. pdf.js is loaded lazily so the
// Legacy build: the default one needs Promise.try (Node 22 / Safari < 18.2 lack it).
// ~400 KB library is only downloaded when someone actually uploads a PDF.
export async function extractPdfText(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  }
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      let text = '';
      for (const item of content.items) {
        if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
      }
      pages.push(text);
    }
    return pages.join('\n');
  } finally {
    void task.destroy();
  }
}
