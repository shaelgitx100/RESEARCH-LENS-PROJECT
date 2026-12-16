export type PdfUploadPhase =
  | 'idle'
  | 'authorizing'
  | 'uploading'
  | 'verifying'
  | 'saving'
  | 'processing'
  | 'completed'
  | 'failed';

export interface UploadProgressInfo {
  percentage: number;
  loadedBytes: number;
  totalBytes: number;
}

export interface UploadPdfOptions {
  file: File;
  uploadId?: string;
  projectId?: string;
  title?: string;
  headers: Record<string, string>;
  signal?: AbortSignal;
  onPhaseChange?: (phase: PdfUploadPhase) => void;
  onProgress?: (percentage: number, detail?: UploadProgressInfo) => void;
}

export interface UploadPdfResult {
  paper: any;
  job?: any;
  ocrPending?: boolean;
  deduplicated?: boolean;
  characters: number;
  pages: number;
  ocrApplied?: boolean;
}

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const SINGLE_REQUEST_LIMIT = 3.8 * 1024 * 1024;
const CHUNK_SIZE_BYTES = 4 * 1024 * 1024;
const CHUNK_UPLOAD_CONCURRENCY = 3;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function uploadViaServerForm(params: {
  file: File;
  uploadId: string;
  projectId?: string;
  title?: string;
  authHeaders: Record<string, string>;
  signal?: AbortSignal;
  onPhaseChange?: (phase: PdfUploadPhase) => void;
  onProgress?: (percentage: number, detail?: UploadProgressInfo) => void;
}): Promise<UploadPdfResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/papers/upload');
    xhr.timeout = 55_000;
    Object.entries(params.authHeaders).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    const abortHandler = () => xhr.abort();
    params.signal?.addEventListener('abort', abortHandler, { once: true });

    xhr.ontimeout = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Upload timed out after 55 seconds. Please check your connection and retry.'));
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        params.onPhaseChange?.('uploading');
        params.onProgress?.(pct, { percentage: pct, loadedBytes: ev.loaded, totalBytes: ev.total });
      }
    };

    xhr.upload.onload = () => {
      params.onPhaseChange?.('processing');
      params.onProgress?.(100, { percentage: 100, loadedBytes: params.file.size, totalBytes: params.file.size });
    };

    xhr.onload = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      let payload: any = {};
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = { error: xhr.responseText || `Upload failed (${xhr.status})` };
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onPhaseChange?.(payload?.ocrPending ? 'processing' : 'completed');
        resolve(payload as UploadPdfResult);
      } else {
        reject(new Error(payload?.error || `PDF upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Network error while uploading PDF.'));
    };

    xhr.onabort = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Upload cancelled.'));
    };

    const form = new FormData();
    form.append('file', params.file);
    form.append('uploadId', params.uploadId);
    if (params.projectId) form.append('projectId', params.projectId);
    if (params.title) form.append('title', params.title);
    xhr.send(form);
  });
}

function sendChunkXhr(params: {
  chunk: Blob;
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  authHeaders: Record<string, string>;
  signal?: AbortSignal;
  onChunkProgress: (loadedInChunk: number) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/papers/upload/chunk');
    xhr.timeout = 40_000;
    Object.entries(params.authHeaders).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    const abortHandler = () => xhr.abort();
    params.signal?.addEventListener('abort', abortHandler, { once: true });

    xhr.ontimeout = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Chunk upload timed out. Please retry.'));
    };

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        params.onChunkProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onChunkProgress(params.chunk.size);
        resolve();
      } else {
        let payload: any = {};
        try {
          payload = JSON.parse(xhr.responseText);
        } catch {}
        reject(new Error(payload?.error || `Chunk upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Network error while uploading PDF chunk.'));
    };

    xhr.onabort = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Upload cancelled.'));
    };

    const form = new FormData();
    form.append('chunk', params.chunk, `chunk-${params.chunkIndex}.pdf`);
    form.append('uploadId', params.uploadId);
    form.append('chunkIndex', String(params.chunkIndex));
    form.append('totalChunks', String(params.totalChunks));
    xhr.send(form);
  });
}

async function postUploadJson(
  url: string,
  body: Record<string, unknown>,
  authHeaders: Record<string, string>,
  signal?: AbortSignal,
): Promise<any> {
  const controller = new AbortController();
  const abortHandler = () => controller.abort();

  signal?.addEventListener('abort', abortHandler, { once: true });

  const timeout = window.setTimeout(() => controller.abort(), 35_000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let payload: any = {};

    try {
      payload = JSON.parse(text);
    } catch {
      payload = {
        error: text || `Request failed (${response.status}).`,
      };
    }

    if (!response.ok) {
      throw new Error(
        payload?.error || `Upload request failed (${response.status}).`,
      );
    }

    return payload;
  } catch (error: any) {
    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    if (error?.name === 'AbortError') {
      throw new Error('Upload request timed out. Please retry.');
    }

    throw error;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', abortHandler);
  }
}

function uploadPdfToBlob(params: {
  file: File;
  presignedUrl: string;
  signal?: AbortSignal;
  onProgress?: (percentage: number, detail?: UploadProgressInfo) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open('PUT', params.presignedUrl);
    xhr.timeout = 120_000;
    xhr.setRequestHeader('Content-Type', 'application/pdf');

    const abortHandler = () => xhr.abort();

    params.signal?.addEventListener('abort', abortHandler, { once: true });

    const cleanup = () => {
      params.signal?.removeEventListener('abort', abortHandler);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percentage = Math.min(
          99,
          Math.round((event.loaded / event.total) * 100),
        );

        params.onProgress?.(percentage, {
          percentage,
          loadedBytes: event.loaded,
          totalBytes: event.total,
        });
      }
    };

    xhr.onload = () => {
      cleanup();

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(
          new Error(
            `Private PDF storage upload failed (${xhr.status}).`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error('Network error while uploading PDF to private storage.'),
      );
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(
        new Error('PDF storage upload timed out. Please retry.'),
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(new Error('Upload cancelled.'));
    };

    if (params.signal?.aborted) {
      xhr.abort();
      return;
    }

    xhr.send(params.file);
  });
}


export async function uploadPdfDirect({
  file,
  uploadId: providedUploadId,
  projectId,
  title,
  headers,
  signal,
  onPhaseChange,
  onProgress,
}: UploadPdfOptions): Promise<UploadPdfResult> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Only PDF files (.pdf) are supported.');
  }
  if (file.size === 0) {
    throw new Error('The selected PDF file is empty.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('This PDF exceeds the 25 MB maximum upload limit.');
  }

  const uploadId =
    providedUploadId ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const authHeaders: Record<string, string> = {};
  if (headers.Authorization) authHeaders.Authorization = headers.Authorization;
  if (headers['X-Workspace-Id']) authHeaders['X-Workspace-Id'] = headers['X-Workspace-Id'];

  const isLocalhost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'].includes(window.location.hostname.toLowerCase());

  if (file.size <= SINGLE_REQUEST_LIMIT || isLocalhost) {
    onPhaseChange?.('uploading');
    onProgress?.(0, { percentage: 0, loadedBytes: 0, totalBytes: file.size });
    return uploadViaServerForm({
      file,
      uploadId,
      projectId,
      title,
      authHeaders,
      signal,
      onPhaseChange,
      onProgress,
    });
  }

  // Chunk PDFs larger than the Vercel request limit into near-maximum safe 4 MiB pieces.
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);
  let uploadedBytes = 0;
  const uploadedByChunk = new Map<number, number>();

  try {
    onPhaseChange?.('uploading');
    onProgress?.(0, { percentage: 0, loadedBytes: 0, totalBytes: file.size });

    for (let batchStart = 0; batchStart < totalChunks; batchStart += CHUNK_UPLOAD_CONCURRENCY) {
      if (signal?.aborted) throw new Error('Upload cancelled.');
      const batch = Array.from(
        { length: Math.min(CHUNK_UPLOAD_CONCURRENCY, totalChunks - batchStart) },
        (_, offset) => batchStart + offset,
      );
      const outcomes = await Promise.allSettled(batch.map(async (i) => {
        const start = i * CHUNK_SIZE_BYTES;
        const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
        const chunk = file.slice(start, end);
        await sendChunkXhr({
          chunk,
          uploadId,
          chunkIndex: i,
          totalChunks,
          authHeaders,
          signal,
          onChunkProgress: (loadedInChunk) => {
            const previous = uploadedByChunk.get(i) || 0;
            uploadedBytes += Math.max(0, loadedInChunk - previous);
            uploadedByChunk.set(i, Math.max(previous, loadedInChunk));
            const totalLoaded = Math.min(file.size, uploadedBytes);
            const pct = Math.min(99, Math.round((totalLoaded / file.size) * 100));
            onProgress?.(pct, { percentage: pct, loadedBytes: totalLoaded, totalBytes: file.size });
          },
        });
        const previous = uploadedByChunk.get(i) || 0;
        uploadedBytes += Math.max(0, chunk.size - previous);
        uploadedByChunk.set(i, chunk.size);
      }));
      const failed = outcomes.find((outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected');
      if (failed) throw failed.reason;
    }

    onPhaseChange?.('saving');
    onProgress?.(100, { percentage: 100, loadedBytes: file.size, totalBytes: file.size });

    const finalizeController = new AbortController();
    const onCallerAbort = () => finalizeController.abort();
    signal?.addEventListener('abort', onCallerAbort, { once: true });
    const finalizeTimeout = window.setTimeout(() => finalizeController.abort(), 35_000);

    let finalizeResponse: Response;
    try {
      finalizeResponse = await fetch('/api/papers/upload/finalize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        signal: finalizeController.signal,
        body: JSON.stringify({
          uploadId,
          fileName: file.name,
          fileSize: file.size,
          totalChunks,
          title,
          projectId,
        }),
      });
    } finally {
      window.clearTimeout(finalizeTimeout);
      signal?.removeEventListener('abort', onCallerAbort);
    }

    const text = await finalizeResponse.text();
    let payload: any = {};
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text || `Finalize failed (${finalizeResponse.status})` };
    }

    if (!finalizeResponse.ok) {
      throw new Error(payload?.error || `Could not save uploaded PDF (${finalizeResponse.status}).`);
    }

    onPhaseChange?.(payload?.ocrPending ? 'processing' : 'completed');
    return payload as UploadPdfResult;
  } catch (err: any) {
    if (signal?.aborted) throw new Error('Upload cancelled.');
    onPhaseChange?.('failed');
    if (err?.name === 'AbortError') {
      throw new Error('Finalizing PDF timed out. Please click Retry.');
    }
    throw err;
  }
}
