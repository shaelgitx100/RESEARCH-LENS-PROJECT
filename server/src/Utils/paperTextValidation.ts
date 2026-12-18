export const MIN_ANALYSIS_TEXT_CHARS = 80;

const PAGE_MARKER_REGEX = /\[Page\s+\d+\]/gi;
const HTML_TAG_REGEX = /<[^>]+>/g;

/**
 * Normalize paper text for analysis eligibility checks without altering stored content.
 * Strips page markers, HTML tags, and collapses whitespace so empty scaffolding
 * cannot falsely satisfy the 80-character minimum.
 */
export function getMeaningfulPaperText(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\u0000/g, '')
    .replace(PAGE_MARKER_REGEX, ' ')
    .replace(HTML_TAG_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type PaperAnalysisReadinessStatus =
  | 'ready'
  | 'upload_pending'
  | 'upload_failed'
  | 'extraction_pending'
  | 'extraction_failed'
  | 'insufficient_content';

export interface PaperAnalysisReadiness {
  ready: boolean;
  status: PaperAnalysisReadinessStatus;
  reason?: string;
  abstractChars: number;
  extractedChars: number;
  hasPdfSource: boolean;
}

export function evaluatePaperAnalysisReadiness(paper: {
  abstract?: string | null;
  extractedText?: string | null;
  uploadStatus?: string | null;
  processingStatus?: string | null;
  hasPdf?: boolean | null;
  blobUrl?: string | null;
  blobPathname?: string | null;
  fileName?: string | null;
  uploadId?: string | null;
}): PaperAnalysisReadiness {
  const meaningfulAbstract = getMeaningfulPaperText(paper.abstract);
  const meaningfulExtracted = getMeaningfulPaperText(paper.extractedText);
  const abstractChars = meaningfulAbstract.length;
  const extractedChars = meaningfulExtracted.length;
  const hasPdfSource = Boolean(
    paper.hasPdf || paper.blobUrl || paper.blobPathname || paper.uploadId || paper.fileName,
  );

  if (paper.uploadStatus === 'pending_upload' || paper.uploadStatus === 'uploading') {
    return {
      ready: false,
      status: 'upload_pending',
      reason: 'The PDF upload has not completed yet. Please wait for the upload to finish.',
      abstractChars,
      extractedChars,
      hasPdfSource,
    };
  }

  if (paper.uploadStatus === 'failed') {
    return {
      ready: false,
      status: 'upload_failed',
      reason: 'The previous PDF upload failed. Please upload the PDF again.',
      abstractChars,
      extractedChars,
      hasPdfSource,
    };
  }

  if (abstractChars >= MIN_ANALYSIS_TEXT_CHARS || extractedChars >= MIN_ANALYSIS_TEXT_CHARS) {
    return {
      ready: true,
      status: 'ready',
      abstractChars,
      extractedChars,
      hasPdfSource,
    };
  }

  if (paper.processingStatus === 'processing' || paper.processingStatus === 'pending_upload' || paper.processingStatus === 'uploading') {
    return {
      ready: false,
      status: 'extraction_pending',
      reason: 'Your PDF has been uploaded successfully. We are extracting its content. Analysis will become available when extraction is complete.',
      abstractChars,
      extractedChars,
      hasPdfSource,
    };
  }

  if (paper.processingStatus === 'failed') {
    return {
      ready: false,
      status: 'extraction_failed',
      reason: 'We could not extract readable text from this PDF. You can retry extraction or upload another copy.',
      abstractChars,
      extractedChars,
      hasPdfSource,
    };
  }

  return {
    ready: false,
    status: 'insufficient_content',
    reason: 'This paper needs an abstract or extracted text of at least 80 characters before analysis.',
    abstractChars,
    extractedChars,
    hasPdfSource,
  };
}
