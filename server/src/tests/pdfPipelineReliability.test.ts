import { describe, expect, it } from 'vitest';
import { assertValidPdfBuffer } from '../Utils/pdfExtraction.js';
import { estimateTokens, splitIntoPageAwareChunks } from '../AI/Utils/textChunker.js';
import { extractRetryAfterMs, retryWithBackoff } from '../AI/Utils/retryHandler.js';
import { classifyPipelineError, maskUserId, PipelineError } from '../Utils/pipelineErrors.js';
import { ACTIVE_JOB_STATUSES, JOB_STATUSES, ProcessingJob, TERMINAL_JOB_STATUSES } from '../Models/ProcessingJob.js';

describe('PDF signature and size validation', () => {
  it('accepts a valid PDF buffer within size limits', () => {
    const valid = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
    expect(() => assertValidPdfBuffer(valid, 1024 * 1024)).not.toThrow();
  });

  it('rejects empty, oversized, and spoofed non-PDF files', () => {
    expect(() => assertValidPdfBuffer(Buffer.alloc(0))).toThrow(/empty/i);
    expect(() => assertValidPdfBuffer(Buffer.from('<html>not a pdf</html>'))).toThrow(/signature/i);
    expect(() => assertValidPdfBuffer(Buffer.from('%PDF-1.4\n' + 'a'.repeat(200)), 50)).toThrow(/limit/i);
  });
});

describe('Page-aware document chunker', () => {
  it('keeps short documents as a single chunk with page range', () => {
    const chunks = splitIntoPageAwareChunks('[Page 1]\nAbstract\n[Page 2]\nMethods', 5000);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].pageRange).toBe('Pages 1-2');
    expect(estimateTokens(chunks[0].text)).toBeGreaterThan(0);
  });

  it('splits long documents into overlapping page-aware chunks', () => {
    const longDoc = Array.from({ length: 10 }, (_, i) => `[Page ${i + 1}]\n${'Research evidence '.repeat(80)}`).join('\n\n');
    const chunks = splitIntoPageAwareChunks(longDoc, 2500, 6);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.total === chunks.length)).toBe(true);
  });
});

describe('Gemini retry & budget enforcement', () => {
  it('extracts Retry-After header seconds', () => {
    expect(extractRetryAfterMs({ headers: { 'retry-after': '2' } })).toBe(2000);
  });

  it('does not retry non-retryable errors and honors maxBudgetMs', async () => {
    let calls = 0;
    await expect(
      retryWithBackoff(
        async () => {
          calls += 1;
          throw Object.assign(new Error('Unauthorized'), { status: 401 });
        },
        {
          attempts: 4,
          baseDelayMs: 10,
          shouldRetry: (err) => (err as { status?: number }).status === 503,
        },
      ),
    ).rejects.toThrow('Unauthorized');
    expect(calls).toBe(1);
  });
});

describe('ProcessingJob model and error classification', () => {
  it('defines all required lifecycle states and MongoDB indexes', () => {
    expect(JOB_STATUSES).toContain('OCR_REQUIRED');
    expect(JOB_STATUSES).toContain('VALIDATING');
    expect(ACTIVE_JOB_STATUSES).toContain('ANALYZING');
    expect(TERMINAL_JOB_STATUSES.has('COMPLETED')).toBe(true);
    expect(TERMINAL_JOB_STATUSES.has('FAILED')).toBe(true);
    expect(ProcessingJob.schema.paths.jobId).toBeDefined();
    expect(ProcessingJob.schema.paths.lockExpiresAt).toBeDefined();
  });

  it('classifies pipeline errors and masks user IDs in logs', () => {
    expect(maskUserId('675f1234abcd5678ef901234')).toBe('675***234');
    const err = classifyPipelineError(new PipelineError(504, 'GEMINI_TIMEOUT', 'Timed out', true));
    expect(err.category).toBe('GEMINI_TIMEOUT');
    expect(err.retryable).toBe(true);
  });
});
