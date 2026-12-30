// PDF scripts in. Main process only. pdf.js reads each page's text and positions; script.js
// rebuilds the lines.
// Imported files are hostile: font code evaluation is off (a 2024 pdf.js flaw used it to run code),
// no fonts are
// loaded, pages are capped, and nothing is rendered.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { pdfLayout } from '../src/engine/script.js';

// run pdf.js in this process instead of loading a worker file (works inside the packaged app)
globalThis.pdfjsWorker = worker;
export const MAX_PAGES = 400;

export async function pdfToText(bytes) {
  const task = getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const page = await doc.getPage(n),
        tc = await page.getTextContent();
      pages.push(
        tc.items
          .filter(i => typeof i.str === 'string')
          .map(i => ({
            str: i.str,
            x: i.transform[4],
            y: i.transform[5],
            w: i.width,
            h: i.height || Math.hypot(i.transform[2], i.transform[3]),
          })),
      );
      page.cleanup();
    }
    return pdfLayout(pages);
  } finally {
    await task.destroy();
  }
}
