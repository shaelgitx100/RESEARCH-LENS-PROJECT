import { randomUUID } from 'node:crypto';
import { Analysis, Paper } from '../model/index.js';
import {
  ACTIVE_JOB_STATUSES,
  ProcessingJob,
  TERMINAL_JOB_STATUSES,
  type JobStatus,
} from '../Models/ProcessingJob.js';
import { fetchPdfBufferFromPaper } from './blobPdfService.js';
import { extractPdfPagesAndMetadata, PDF_LIMITS } from '../Utils/pdfExtraction.js';
import { extractPagesOcrWithGemini } from '../AI/Services/visualIntelligence.service.js';
import { generatePaperAnalysis, summarizeChunkForSynthesis } from '../AI/Clients/geminiClient.js';
import { splitIntoPageAwareChunks } from '../AI/Utils/textChunker.js';
import { validateEvidenceQuotes } from '../AI/Utils/evidenceValidator.js';
import { DEFAULT_ANALYSIS_PREFERENCES, type AnalysisPreferences } from '../AI/Types/paper.types.js';
import { enqueuePaperEnrichment } from './paperEnrichmentService.js';
import { classifyPipelineError, logPipelineEvent, PipelineError } from '../Utils/pipelineErrors.js';
import {
  evaluatePaperAnalysisReadiness,
  getMeaningfulPaperText,
  MIN_ANALYSIS_TEXT_CHARS,
} from '../Utils/paperTextValidation.js';

export const JOB_STAGE_MAP: Record<JobStatus, { stage: string; progress: number }> = {
  UPLOADED: { stage: 'uploading_pdf', progress: 10 },
  QUEUED: { stage: 'validating_document', progress: 15 },
  EXTRACTING: { stage: 'extracting_text', progress: 25 },
  OCR_REQUIRED: { stage: 'performing_ocr', progress: 35 },
  OCR_PROCESSING: { stage: 'performing_ocr', progress: 45 },
  ANALYZING: { stage: 'analyzing_methodology', progress: 65 },
  VALIDATING: { stage: 'validating_evidence', progress: 85 },
  SAVING: { stage: 'saving_results', progress: 95 },
  COMPLETED: { stage: 'completed', progress: 100 },
  RETRYING: { stage: 'retrying', progress: 40 },
  FAILED: { stage: 'failed', progress: 0 },
  CANCELLED: { stage: 'cancelled', progress: 0 },
};

const LOCK_TTL_MS = 50_000;

export async function dispatchToExternalQueueIfConfigured(jobId: string): Promise<void> {
  const qstashToken = (process.env.QSTASH_TOKEN || '').trim();
  const appBaseUrl = (process.env.APP_PUBLIC_URL || process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '').trim();
  if (!qstashToken || !appBaseUrl) return;

  const targetUrl = `${appBaseUrl.replace(/\/$/, '')}/api/papers/jobs/${encodeURIComponent(jobId)}/process`;
  try {
    await fetch(`https://qstash.upstash.io/v2/publish/${targetUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${qstashToken}`,
        'Content-Type': 'application/json',
        'Upstash-Retries': '3',
      },
      body: JSON.stringify({ jobId }),
      signal: AbortSignal.timeout(4_000),
    });
  } catch (err) {
    logPipelineEvent('warn', 'qstash_dispatch_skipped', {
      jobId,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function enqueuePaperJob(params: {
  userId: string;
  workspaceId: string;
  paperId: string;
  fileId?: string;
  jobType: 'pdf_pipeline' | 'paper_analysis';
  analysisPreferences?: AnalysisPreferences;
  idempotencyKey?: string;
  autoAnalyze?: boolean;
}) {
  const existing = await ProcessingJob.findOne({
    userId: params.userId,
    paperId: params.paperId,
    status: { $in: ACTIVE_JOB_STATUSES },
  }).lean() as any;

  if (existing) {
    if (params.jobType === 'paper_analysis' && existing.jobType === 'pdf_pipeline' && !existing.processingMetadata?.autoAnalyze) {
      const updated = await ProcessingJob.findOneAndUpdate(
        { jobId: existing.jobId },
        {
          $set: {
            'processingMetadata.autoAnalyze': true,
            ...(params.analysisPreferences ? { 'processingMetadata.analysisPreferences': params.analysisPreferences } : {}),
          },
        },
        { new: true },
      ).lean();
      return { job: updated || existing, deduplicated: true };
    }
    return { job: existing, deduplicated: true };
  }

  if (params.idempotencyKey) {
    const byKey = await ProcessingJob.findOne({
      userId: params.userId,
      idempotencyKey: params.idempotencyKey,
    }).lean() as any;
    if (byKey) return { job: byKey, deduplicated: true };
  }

  const initialStatus: JobStatus = params.jobType === 'pdf_pipeline' ? 'UPLOADED' : 'QUEUED';
  const stageMeta = JOB_STAGE_MAP[initialStatus];

  const created = await ProcessingJob.create({
    jobId: randomUUID(),
    userId: params.userId,
    workspaceId: params.workspaceId,
    paperId: params.paperId,
    fileId: params.fileId || '',
    jobType: params.jobType,
    idempotencyKey: params.idempotencyKey,
    status: initialStatus,
    currentStage: stageMeta.stage,
    progress: stageMeta.progress,
    attempts: 0,
    maximumAttempts: Math.max(2, Number(process.env.JOB_MAX_ATTEMPTS) || 5),
    processingMetadata: {
      analysisPreferences: params.analysisPreferences || DEFAULT_ANALYSIS_PREFERENCES,
      autoAnalyze: Boolean(params.autoAnalyze),
      ocrPagesCompleted: [],
      chunkSummaries: [],
    },
  });

  logPipelineEvent('info', 'job_enqueued', {
    jobId: created.jobId,
    userId: params.userId,
    paperId: params.paperId,
    stage: created.currentStage,
  });

  await dispatchToExternalQueueIfConfigured(created.jobId);

  return { job: created.toObject(), deduplicated: false };
}

export async function advanceProcessingJobStep(jobId: string, requestId?: string): Promise<any> {
  const existing = await ProcessingJob.findOne({ jobId }).lean() as any;
  if (!existing) throw new PipelineError(404, 'JOB_PROCESSING_ERROR', 'Processing job not found.');
  if (TERMINAL_JOB_STATUSES.has(existing.status)) return existing;

  const now = new Date();
  if (existing.status === 'RETRYING' && existing.nextRetryAt && new Date(existing.nextRetryAt) > now) {
    return existing;
  }

  const workerId = `worker-${randomUUID().slice(0, 8)}`;
  const locked = await ProcessingJob.findOneAndUpdate(
    {
      jobId,
      status: { $in: ACTIVE_JOB_STATUSES },
      $or: [{ lockExpiresAt: null }, { lockExpiresAt: { $lte: now } }],
    },
    {
      $set: {
        lockOwner: workerId,
        lockExpiresAt: new Date(Date.now() + LOCK_TTL_MS),
        startedAt: existing.startedAt || now,
      },
    },
    { new: true },
  );

  if (!locked) {
    // Another worker currently holds an active lock for this job.
    return ProcessingJob.findOne({ jobId }).lean();
  }

  const stepStartedAt = Date.now();
  try {
    const paper = await Paper.findOne({
      _id: locked.paperId,
      ownerId: locked.userId,
      workspaceId: locked.workspaceId,
    }).select('+pdfData blobUrl blobPathname uploadId ownerId fileName title authors abstract publicationYear venue extractedText pageCount uploadStatus processingStatus hasPdf');

    if (!paper) {
      throw new PipelineError(404, 'JOB_PROCESSING_ERROR', 'Associated paper record was not found.');
    }

    const meta = { ...(locked.processingMetadata || {}) };

    // STAGE 1: PDF Extraction (also safely resumes if a prior worker crashed/retried during EXTRACTING)
    const hasMeaningfulExtracted = getMeaningfulPaperText(paper.extractedText).length >= MIN_ANALYSIS_TEXT_CHARS;
    const scannedPagesList: number[] = Array.isArray(meta.scannedPages) ? meta.scannedPages : [];
    const completedOcrList: number[] = Array.isArray(meta.ocrPagesCompleted) ? meta.ocrPagesCompleted : [];
    const hasPendingOcr = scannedPagesList.some((p) => !completedOcrList.includes(p));
    const shouldRunExtraction =
      (locked.status === 'UPLOADED' ||
        locked.status === 'QUEUED' ||
        locked.status === 'EXTRACTING' ||
        (locked.status === 'RETRYING' && !hasPendingOcr)) &&
      (locked.jobType === 'pdf_pipeline' || !hasMeaningfulExtracted);

    if (
      shouldRunExtraction &&
      !hasPendingOcr
    ) {
      if (paper.blobUrl || paper.blobPathname || (paper as any).pdfData || (paper as any).uploadId) {
        locked.status = 'EXTRACTING';
        locked.currentStage = 'extracting_text';
        locked.progress = 25;
        await locked.save();

        logPipelineEvent('info', 'extraction_started', {
          requestId,
          jobId: locked.jobId,
          userId: String(locked.userId),
          paperId: String(paper._id),
          stage: 'extracting_text',
        });

        const buffer = await fetchPdfBufferFromPaper(paper as any);
        if (!buffer) {
          throw new PipelineError(502, 'STORAGE_ERROR', 'Could not retrieve the uploaded PDF from storage.', true);
        }

        const extracted = await extractPdfPagesAndMetadata(buffer, paper.fileName || paper.title || 'paper.pdf', paper.title);
        paper.title = extracted.title;
        if (extracted.authors.length && (!paper.authors || paper.authors.length === 0)) {
          paper.authors = extracted.authors;
        }
        if (extracted.extractedText && extracted.extractedText.trim().length > (paper.extractedText || '').trim().length) {
          paper.extractedText = extracted.extractedText;
        }
        paper.pageCount = extracted.totalPages;
        if (Object.keys(extracted.identifiers).length) {
          paper.discoveredIdentifiers = extracted.identifiers;
        }

        meta.totalPages = extracted.totalPages;
        meta.isScanned = extracted.isScanned;
        meta.isMixed = extracted.isMixed;
        meta.scannedPages = extracted.scannedPages;
        meta.ocrPagesCompleted = [];
        meta.extractedCharacters = (paper.extractedText || '').length;

        logPipelineEvent('info', 'extraction_completed', {
          requestId,
          jobId: locked.jobId,
          userId: String(locked.userId),
          paperId: String(paper._id),
          stage: 'extracting_text',
          detail: `pages=${extracted.totalPages},chars=${meta.extractedCharacters},scanned=${extracted.isScanned}`,
        });

        if (extracted.isScanned || (extracted.isMixed && extracted.scannedPages.length > 0)) {
          paper.processingStatus = 'processing';
          await paper.save();
          locked.status = 'OCR_REQUIRED';
          locked.currentStage = 'performing_ocr';
          locked.progress = 35;
          locked.processingMetadata = meta;
          locked.lockOwner = null;
          locked.lockExpiresAt = null;
          await locked.save();
          return locked.toObject();
        }

        if (getMeaningfulPaperText(extracted.extractedText).length < MIN_ANALYSIS_TEXT_CHARS) {
          throw new PipelineError(
            422,
            'PDF_EXTRACTION_ERROR',
            'No readable text could be extracted from this PDF.',
          );
        }

        paper.processingStatus = 'completed';
        await paper.save();
        enqueuePaperEnrichment(String(locked.userId), String(paper._id));

        if (locked.jobType === 'pdf_pipeline' && !meta.autoAnalyze) {
          locked.status = 'COMPLETED';
          locked.currentStage = 'completed';
          locked.progress = 100;
          locked.completedAt = new Date();
          locked.processingMetadata = meta;
          locked.lockOwner = null;
          locked.lockExpiresAt = null;
          await locked.save();
          return locked.toObject();
        }

        locked.status = 'ANALYZING';
        locked.currentStage = 'analyzing_methodology';
        locked.progress = 55;
        locked.processingMetadata = meta;
        locked.lockOwner = null;
        locked.lockExpiresAt = null;
        await locked.save();
        return locked.toObject();
      }
    }

    // STAGE 2: Bounded Page-Level OCR Batch (also resumes if RETRYING with pending OCR pages)
    if (
      locked.status === 'OCR_REQUIRED' ||
      locked.status === 'OCR_PROCESSING' ||
      (locked.status === 'RETRYING' && hasPendingOcr)
    ) {
      const scannedPages: number[] = Array.isArray(meta.scannedPages) ? meta.scannedPages : [];
      const completedOcr: number[] = Array.isArray(meta.ocrPagesCompleted) ? meta.ocrPagesCompleted : [];
      const remainingPages = scannedPages.filter((p) => !completedOcr.includes(p));

      if (remainingPages.length > 0) {
        locked.status = 'OCR_PROCESSING';
        locked.currentStage = 'performing_ocr';
        await locked.save();

        logPipelineEvent('info', 'ocr_started', {
          requestId,
          jobId: locked.jobId,
          userId: String(locked.userId),
          paperId: String(paper._id),
          stage: 'performing_ocr',
          detail: `remainingPages=${remainingPages.length}`,
        });

        const batch = remainingPages.slice(0, PDF_LIMITS.ocrBatchSize);
        const buffer = await fetchPdfBufferFromPaper(paper as any);
        if (!buffer) {
          throw new PipelineError(502, 'STORAGE_ERROR', 'Could not retrieve stored PDF for OCR.', true);
        }

        const ocrText = await extractPagesOcrWithGemini(buffer, batch, 28_000);
        if (ocrText) {
          paper.extractedText = [paper.extractedText || '', ocrText].filter(Boolean).join('\n\n').slice(0, PDF_LIMITS.maxExtractedChars);
        }

        logPipelineEvent('info', 'ocr_completed', {
          requestId,
          jobId: locked.jobId,
          userId: String(locked.userId),
          paperId: String(paper._id),
          stage: 'performing_ocr',
          detail: `batchPages=${batch.length},totalChars=${(paper.extractedText || '').length}`,
        });

        const nextCompleted = [...new Set([...completedOcr, ...batch])];
        meta.ocrPagesCompleted = nextCompleted;
        meta.extractedCharacters = (paper.extractedText || '').length;

        const stillRemaining = scannedPages.filter((p) => !nextCompleted.includes(p));
        if (stillRemaining.length > 0) {
          await paper.save();
          const ratio = nextCompleted.length / Math.max(1, scannedPages.length);
          locked.progress = Math.round(35 + ratio * 15);
          locked.processingMetadata = meta;
          locked.lockOwner = null;
          locked.lockExpiresAt = null;
          await locked.save();
          return locked.toObject();
        }

        if (getMeaningfulPaperText(paper.extractedText).length < MIN_ANALYSIS_TEXT_CHARS) {
          throw new PipelineError(
            422,
            'OCR_ERROR',
            'Automatic OCR could not extract readable text from this scanned PDF.',
          );
        }

        paper.processingStatus = 'completed';
        await paper.save();
        enqueuePaperEnrichment(String(locked.userId), String(paper._id));

        if (locked.jobType === 'pdf_pipeline' && !meta.autoAnalyze) {
          locked.status = 'COMPLETED';
          locked.currentStage = 'completed';
          locked.progress = 100;
          locked.completedAt = new Date();
          locked.processingMetadata = meta;
          locked.lockOwner = null;
          locked.lockExpiresAt = null;
          await locked.save();
          return locked.toObject();
        }
      }

      locked.status = 'ANALYZING';
      locked.currentStage = 'analyzing_methodology';
      locked.progress = 55;
      locked.processingMetadata = meta;
      locked.lockOwner = null;
      locked.lockExpiresAt = null;
      await locked.save();
      return locked.toObject();
    }

    // STAGE 3: Chunked / Synthesized Gemini Analysis
    const readiness = evaluatePaperAnalysisReadiness(paper);
    if (!readiness.ready) {
      throw new PipelineError(
        422,
        readiness.status === 'extraction_failed' ? 'PDF_EXTRACTION_ERROR' : 'FILE_VALIDATION_ERROR',
        readiness.reason || 'This paper needs an abstract or extracted text of at least 80 characters before analysis.',
      );
    }

    const fullSourceText = (
      readiness.extractedChars >= MIN_ANALYSIS_TEXT_CHARS
        ? paper.extractedText
        : paper.abstract
    )!.trim();

    const chunks = splitIntoPageAwareChunks(fullSourceText);
    meta.chunksTotal = chunks.length;
    const chunkSummaries: string[] = Array.isArray(meta.chunkSummaries) ? meta.chunkSummaries : [];

    if (chunks.length > 1 && chunkSummaries.length < chunks.length) {
      const nextChunk = chunks[chunkSummaries.length];
      locked.status = 'ANALYZING';
      locked.currentStage = nextChunk.index === 0 ? 'analyzing_methodology' : 'evaluating_findings';
      locked.progress = Math.round(55 + (chunkSummaries.length / chunks.length) * 20);
      await locked.save();

      const { summary, model } = await summarizeChunkForSynthesis(
        nextChunk.text,
        nextChunk.index,
        chunks.length,
        nextChunk.pageRange,
        paper.title,
        28_000,
      );

      meta.chunkSummaries = [...chunkSummaries, summary];
      meta.chunksCompleted = meta.chunkSummaries.length;
      meta.aiModel = model;
      locked.processingMetadata = meta;
      locked.progress = Math.round(55 + (meta.chunkSummaries.length / chunks.length) * 20);
      locked.lockOwner = null;
      locked.lockExpiresAt = null;
      await locked.save();
      return locked.toObject();
    }

    // Final synthesis stage
    locked.status = 'ANALYZING';
    locked.currentStage = 'discovering_gaps';
    locked.progress = 78;
    await locked.save();

    const synthesisSource =
      chunks.length > 1
        ? [fullSourceText.slice(0, 12_000), ...chunkSummaries].join('\n\n')
        : fullSourceText;

    const rawPrefs: AnalysisPreferences = {
      ...DEFAULT_ANALYSIS_PREFERENCES,
      ...(meta.analysisPreferences || {}),
      customInstructions: meta.analysisPreferences?.customInstructions?.trim() || '',
    };

    const { analysis, model, estimatedInputTokens, usageMetadata } = await generatePaperAnalysis(
      {
        title: paper.title,
        authors: paper.authors || [],
        abstract: paper.abstract,
        publicationYear: paper.publicationYear,
        venue: paper.venue,
        sourceText: synthesisSource,
        analysisPreferences: rawPrefs,
      },
      { timeoutMs: 36_000, maxBudgetMs: 44_000 },
    );

    locked.status = 'VALIDATING';
    locked.currentStage = 'validating_evidence';
    locked.progress = 88;
    await locked.save();

    const validatedAnalysis = validateEvidenceQuotes(analysis, fullSourceText);

    locked.status = 'SAVING';
    locked.currentStage = 'saving_results';
    locked.progress = 95;
    await locked.save();

    const savedAnalysis = await Analysis.create({
      paperId: paper._id,
      workspaceId: locked.workspaceId,
      ownerId: locked.userId,
      researchObjective: validatedAnalysis.objective,
      methodology: validatedAnalysis.methodology,
      datasets: validatedAnalysis.datasets,
      findings: validatedAnalysis.findings,
      limitations: validatedAnalysis.limitations,
      futureWork: validatedAnalysis.futureWork,
      contributions: validatedAnalysis.contributions,
      sourceReferences: [paper.fileName || paper.publicationUrl || paper.title],
      analysisStatus: 'Gemini-assisted; researcher review required',
      confidence: validatedAnalysis.overallConfidence,
      deepAnalysis: { ...validatedAnalysis, analysisPreferences: rawPrefs },
      aiProvider: 'Google Gemini',
      aiModel: model,
    });

    meta.analysisId = String(savedAnalysis._id);
    meta.aiModel = model;
    meta.estimatedInputTokens = estimatedInputTokens;
    meta.actualTokenUsage = usageMetadata;
    meta.durationMs = Date.now() - stepStartedAt;

    locked.status = 'COMPLETED';
    locked.currentStage = 'completed';
    locked.progress = 100;
    locked.completedAt = new Date();
    locked.processingMetadata = meta;
    locked.lockOwner = null;
    locked.lockExpiresAt = null;
    await locked.save();

    logPipelineEvent('info', 'job_completed', {
      requestId,
      jobId: locked.jobId,
      userId: String(locked.userId),
      paperId: String(locked.paperId),
      stage: 'completed',
      durationMs: Date.now() - stepStartedAt,
      model,
    });

    return locked.toObject();
  } catch (err) {
    const classified = classifyPipelineError(err);
    const nextAttempts = (locked.attempts || 0) + 1;
    const canRetry = classified.retryable && nextAttempts < (locked.maximumAttempts || 5);
    const retryDelay = Math.min(30_000, 1500 * (2 ** Math.max(0, nextAttempts - 1)));

    locked.attempts = nextAttempts;
    locked.status = canRetry ? 'RETRYING' : 'FAILED';
    locked.currentStage = canRetry ? 'retrying' : 'failed';
    locked.nextRetryAt = canRetry ? new Date(Date.now() + retryDelay) : null;
    locked.lastError = {
      code: String(classified.statusCode),
      category: classified.category,
      message: classified.message,
      retryable: classified.retryable,
      stage: locked.currentStage,
      at: new Date(),
    };
    locked.lockOwner = null;
    locked.lockExpiresAt = null;
    await locked.save().catch(() => {});

    if (!canRetry && (classified.category === 'PDF_EXTRACTION_ERROR' || classified.category === 'OCR_ERROR' || classified.category === 'FILE_VALIDATION_ERROR')) {
      await Paper.updateOne(
        { _id: locked.paperId, ownerId: locked.userId, workspaceId: locked.workspaceId },
        { $set: { processingStatus: 'failed' } },
      ).catch(() => {});
    }

    logPipelineEvent('error', 'job_step_failed', {
      requestId,
      jobId: locked.jobId,
      userId: String(locked.userId),
      paperId: String(locked.paperId),
      stage: locked.currentStage,
      durationMs: Date.now() - stepStartedAt,
      attempt: nextAttempts,
      category: classified.category,
      httpStatus: classified.statusCode,
      recoveryStatus: canRetry ? 'scheduled_retry' : 'terminal_failure',
      detail: classified.message,
    });

    return locked.toObject();
  }
}

export async function retryProcessingJob(jobId: string, userId: string, workspaceId: string) {
  const job = await ProcessingJob.findOne({ jobId, userId, workspaceId });
  if (!job) throw new PipelineError(404, 'JOB_PROCESSING_ERROR', 'Processing job not found.');
  if (job.status === 'COMPLETED') return job.toObject();
  if (job.status === 'CANCELLED') {
    throw new PipelineError(409, 'JOB_PROCESSING_ERROR', 'Cancelled jobs cannot be retried. Start a new analysis.');
  }

  const meta = job.processingMetadata || {};
  const scannedPages: number[] = Array.isArray(meta.scannedPages) ? meta.scannedPages : [];
  const completedOcr: number[] = Array.isArray(meta.ocrPagesCompleted) ? meta.ocrPagesCompleted : [];
  const resumeStatus: JobStatus =
    scannedPages.length > completedOcr.length
      ? 'OCR_PROCESSING'
      : (meta.extractedCharacters ?? 0) >= 80
        ? 'ANALYZING'
        : 'QUEUED';

  job.status = resumeStatus;
  job.currentStage = JOB_STAGE_MAP[resumeStatus].stage;
  job.nextRetryAt = null;
  job.lockOwner = null;
  job.lockExpiresAt = null;
  job.attempts = 0;
  await job.save();

  await dispatchToExternalQueueIfConfigured(job.jobId);
  return job.toObject();
}

export async function cancelProcessingJob(jobId: string, userId: string, workspaceId: string) {
  const job = await ProcessingJob.findOneAndUpdate(
    { jobId, userId, workspaceId, status: { $in: ACTIVE_JOB_STATUSES } },
    {
      $set: {
        status: 'CANCELLED',
        currentStage: 'cancelled',
        lockOwner: null,
        lockExpiresAt: null,
        completedAt: new Date(),
      },
    },
    { new: true },
  ).lean();
  if (!job) {
    const existing = await ProcessingJob.findOne({ jobId, userId, workspaceId }).lean();
    if (!existing) throw new PipelineError(404, 'JOB_PROCESSING_ERROR', 'Processing job not found.');
    return existing;
  }
  return job;
}
