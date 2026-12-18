import type { PDFParse as PDFParseType } from 'pdf-parse';
import { createPdfParser } from './pdfParser.js';
import { PipelineError } from './pipelineErrors.js';
import { getMeaningfulPaperText } from './paperTextValidation.js';
import { extractPublicationIdentifiers } from '../Integrations/publicationIdentifiers.js';

export const PDF_LIMITS = {
  maxSizeBytes: Math.max(1, Number(process.env.PDF_MAX_SIZE_MB) || 25) * 1024 * 1024,
  maxPages: Math.max(10, Number(process.env.PDF_MAX_PAGES) || 250),
  maxOcrPagesTotal: Math.max(1, Number(process.env.PDF_OCR_MAX_PAGES) || 12),
  ocrBatchSize: Math.max(1, Number(process.env.PDF_OCR_BATCH_SIZE) || 4),
  maxExtractedChars: 500_000,
};

export interface ExtractedPdfResult {
  title: string;
  authors: string[];
  extractedText: string;
  totalPages: number;
  isScanned: boolean;
  isMixed: boolean;
  scannedPages: number[];
  identifiers: ReturnType<typeof extractPublicationIdentifiers>;
}

/** Validate %PDF- magic bytes within the first 1024 bytes to prevent MIME spoofing. */
export function assertValidPdfBuffer(buffer: Buffer, maxSizeBytes = PDF_LIMITS.maxSizeBytes): void {
  if (!buffer || buffer.length === 0) {
    throw new PipelineError(400, 'FILE_VALIDATION_ERROR', 'The uploaded PDF file is empty.');
  }
  if (buffer.length > maxSizeBytes) {
    const mb = Math.round(maxSizeBytes / (1024 * 1024));
    throw new PipelineError(413, 'FILE_VALIDATION_ERROR', `PDF exceeds the ${mb} MB maximum upload limit.`);
  }
  const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024)).toString('latin1');
  if (!headerSlice.includes('%PDF-')) {
    throw new PipelineError(415, 'FILE_VALIDATION_ERROR', 'Invalid file signature. Only valid PDF documents are supported.');
  }
}

export async function extractPdfPagesAndMetadata(
  buffer: Buffer,
  originalName: string,
  requestedTitle?: string,
): Promise<ExtractedPdfResult> {
  assertValidPdfBuffer(buffer);

  let parser: PDFParseType | undefined;
  try {
    parser = await createPdfParser(buffer);
    const pdfInfo = await parser.getInfo();
    const info = (pdfInfo as unknown as { info?: Record<string, unknown>; metadata?: unknown; total?: number }).info || {};
    const totalFromInfo = Number((pdfInfo as unknown as { total?: number }).total || 0);
    if (totalFromInfo > PDF_LIMITS.maxPages) {
      throw new PipelineError(
        422,
        'FILE_VALIDATION_ERROR',
        `This PDF has ${totalFromInfo} pages, exceeding the ${PDF_LIMITS.maxPages}-page limit.`,
      );
    }

    const parsed = await parser.getText();
    const totalPages = Math.max(1, parsed.total || totalFromInfo || 1);
    if (totalPages > PDF_LIMITS.maxPages) {
      throw new PipelineError(
        422,
        'FILE_VALIDATION_ERROR',
        `This PDF has ${totalPages} pages, exceeding the ${PDF_LIMITS.maxPages}-page limit.`,
      );
    }

    const pagesList = Array.isArray((parsed as unknown as { pages?: Array<{ num?: number; text?: string }> }).pages)
      ? (parsed as unknown as { pages: Array<{ num?: number; text?: string }> }).pages
      : [];

    const scannedPages: number[] = [];
    const pageTexts: string[] = [];

    if (pagesList.length > 0) {
      pagesList.forEach((p, idx) => {
        const pageNum = p.num || idx + 1;
        const clean = (p.text || '').replace(/\u0000/g, '').trim();
        const nonWs = clean.replace(/\s+/g, '').length;
        if (nonWs < 40) {
          scannedPages.push(pageNum);
        }
        if (clean) {
          pageTexts.push(`[Page ${pageNum}]\n${clean}`);
        }
      });
    } else {
      const clean = (parsed.text || '').replace(/\u0000/g, '').trim();
      if (clean.replace(/\s+/g, '').length < 80) {
        for (let p = 1; p <= Math.min(totalPages, PDF_LIMITS.maxOcrPagesTotal); p += 1) {
          scannedPages.push(p);
        }
      }
      if (clean) pageTexts.push(clean);
    }

    const extractedText = pageTexts.join('\n\n').slice(0, PDF_LIMITS.maxExtractedChars);
    const isScanned = getMeaningfulPaperText(extractedText).length < 80;
    const isMixed = !isScanned && scannedPages.length > 0 && scannedPages.length < totalPages;

    const metadataTitle = typeof info.Title === 'string' ? info.Title.trim() : '';
    const title = (String(requestedTitle || '').trim() || metadataTitle || originalName.replace(/\.pdf$/i, '')).slice(0, 500);
    const metadataAuthor = typeof info.Author === 'string' ? info.Author.trim() : '';
    const metadataText = JSON.stringify({ info, metadata: (pdfInfo as unknown as { metadata?: unknown }).metadata });
    const identifiers = extractPublicationIdentifiers([originalName, metadataText, extractedText].join('\n'));

    return {
      title,
      authors: metadataAuthor ? metadataAuthor.split(/\s*;\s*/).filter(Boolean).slice(0, 100) : [],
      extractedText,
      totalPages,
      isScanned,
      isMixed,
      scannedPages: scannedPages.slice(0, PDF_LIMITS.maxOcrPagesTotal),
      identifiers,
    };
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    const msg = error instanceof Error ? error.message : String(error);
    const lower = msg.toLowerCase();
    if (lower.includes('password') || lower.includes('encrypt')) {
      throw new PipelineError(
        422,
        'FILE_VALIDATION_ERROR',
        'This PDF is password-protected or encrypted. Remove the password before uploading.',
      );
    }
    // Valid %PDF- signature already passed assertValidPdfBuffer; if pdf-parse/pdfjs-dist
    // fails in serverless (e.g. non-standard xref/fonts/worker), hand off to Gemini PDF extraction.
    console.warn('[PDF] pdf-parse could not parse text layer; falling back to Gemini PDF extraction:', msg.slice(0, 200));
    const fallbackTitle = (String(requestedTitle || '').trim() || originalName.replace(/\.pdf$/i, '')).slice(0, 500);
    return {
      title: fallbackTitle,
      authors: [],
      extractedText: '',
      totalPages: 1,
      isScanned: true,
      isMixed: false,
      scannedPages: [1, 2, 3, 4],
      identifiers: extractPublicationIdentifiers(originalName),
    };
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }
}
