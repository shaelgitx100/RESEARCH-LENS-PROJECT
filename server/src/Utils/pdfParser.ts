import type { PDFParse as PDFParseType } from 'pdf-parse';

let workerInitialized = false;

/**
 * Ensure pdfjs-dist's worker module is registered on globalThis so
 * Vercel / esbuild serverless bundles never fail with "Setting up fake worker failed".
 */
export async function createPdfParser(data: Buffer): Promise<PDFParseType> {
  if (!workerInitialized) {
    try {
      // @ts-expect-error pdfjs-dist worker entry does not ship a .d.ts file
      const worker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
      (globalThis as Record<string, unknown>).pdfjsWorker = worker;
    } catch {
      // Fallback to default pdf-parse worker resolution if direct import is unavailable
    }
    workerInitialized = true;
  }
  const { PDFParse } = await import('pdf-parse');
  return new PDFParse({ data });
}
