export interface ProcessingJobRecord {
  jobId: string;
  paperId: string;
  jobType: 'pdf_pipeline' | 'paper_analysis';
  status:
    | 'UPLOADED'
    | 'QUEUED'
    | 'EXTRACTING'
    | 'OCR_REQUIRED'
    | 'OCR_PROCESSING'
    | 'ANALYZING'
    | 'VALIDATING'
    | 'SAVING'
    | 'COMPLETED'
    | 'RETRYING'
    | 'FAILED'
    | 'CANCELLED';
  currentStage: string;
  progress: number;
  attempts: number;
  maximumAttempts: number;
  nextRetryAt?: string | null;
  lastError?: {
    code?: string;
    category?: string;
    message?: string;
    retryable?: boolean;
    stage?: string;
  };
  processingMetadata?: {
    totalPages?: number;
    ocrPagesCompleted?: number[];
    scannedPages?: number[];
    chunksCompleted?: number;
    chunksTotal?: number;
    analysisId?: string;
    aiModel?: string;
  };
}

export const TERMINAL_JOB_STATUSES = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);

export const PIPELINE_STAGES: Array<{ key: string; label: string }> = [
  { key: 'uploading_pdf', label: 'Uploading PDF' },
  { key: 'validating_document', label: 'Validating document' },
  { key: 'extracting_text', label: 'Extracting text' },
  { key: 'performing_ocr', label: 'Performing OCR (if needed)' },
  { key: 'analyzing_methodology', label: 'Analyzing research methodology' },
  { key: 'evaluating_findings', label: 'Evaluating findings' },
  { key: 'discovering_gaps', label: 'Discovering research gaps' },
  { key: 'validating_evidence', label: 'Validating evidence' },
  { key: 'saving_results', label: 'Saving results' },
  { key: 'completed', label: 'Analysis completed' },
];

export function stageDisplayLabel(job: ProcessingJobRecord | null): string {
  if (!job) return 'Preparing job…';
  if (job.status === 'RETRYING') {
    return `Temporary provider delay — retrying (attempt ${job.attempts}/${job.maximumAttempts})…`;
  }
  if (job.status === 'FAILED') {
    return job.lastError?.message || 'Processing failed.';
  }
  if (job.status === 'CANCELLED') {
    return 'Processing cancelled.';
  }
  const found = PIPELINE_STAGES.find((s) => s.key === job.currentStage);
  if (found) {
    if (job.currentStage === 'performing_ocr' && job.processingMetadata?.scannedPages?.length) {
      const done = job.processingMetadata.ocrPagesCompleted?.length ?? 0;
      const total = job.processingMetadata.scannedPages.length;
      return `${found.label} (${done}/${total} pages)`;
    }
    if ((job.processingMetadata?.chunksTotal ?? 0) > 1 && job.status === 'ANALYZING') {
      const done = job.processingMetadata?.chunksCompleted ?? 0;
      const total = job.processingMetadata?.chunksTotal ?? 1;
      return `${found.label} (section ${Math.min(done + 1, total)}/${total})`;
    }
    return found.label;
  }
  return 'Processing document…';
}

async function readJsonSafe(res: Response) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text || `Request failed (${res.status})` };
  }
}

export async function runDurableJobToCompletion(params: {
  initialJob: ProcessingJobRecord;
  headers: Record<string, string>;
  signal?: AbortSignal;
  onUpdate: (job: ProcessingJobRecord) => void;
}): Promise<{ job: ProcessingJobRecord; analysis?: any; paper?: any }> {
  let currentJob = params.initialJob;
  let latestAnalysis: any = undefined;
  let latestPaper: any = undefined;
  params.onUpdate(currentJob);

  while (!TERMINAL_JOB_STATUSES.has(currentJob.status)) {
    if (params.signal?.aborted) {
      throw new Error('Polling paused.');
    }

    if (currentJob.status === 'RETRYING' && currentJob.nextRetryAt) {
      const waitMs = Math.max(800, Math.min(8000, new Date(currentJob.nextRetryAt).getTime() - Date.now()));
      await new Promise((resolve) => window.setTimeout(resolve, waitMs));
    }

    const stepResponse = await fetch(`/api/papers/jobs/${encodeURIComponent(currentJob.jobId)}/step`, {
      method: 'POST',
      headers: {
        ...params.headers,
        'Content-Type': 'application/json',
      },
      signal: params.signal,
    });
    const data = await readJsonSafe(stepResponse);
    if (!stepResponse.ok) {
      throw new Error(data?.error || `Job step failed (${stepResponse.status}).`);
    }
    currentJob = data.job as ProcessingJobRecord;
    if (data.analysis) latestAnalysis = data.analysis;
    if (data.paper) latestPaper = data.paper;
    params.onUpdate(currentJob);

    if (!TERMINAL_JOB_STATUSES.has(currentJob.status)) {
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    }
  }

  return { job: currentJob, analysis: latestAnalysis, paper: latestPaper };
}
