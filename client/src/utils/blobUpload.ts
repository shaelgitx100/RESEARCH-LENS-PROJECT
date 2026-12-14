import { upload } from '@vercel/blob/client';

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
const LEGACY_SERVERLESS_LIMIT = 4.4 * 1024 * 1024;
const DIRECT_UPLOAD_TIMEOUT_MS = 180_000;
let blobKnownUnavailable = false;

function uploadViaServerForm(params: {
  file: File;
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
    xhr.timeout = 45_000;
    Object.entries(params.authHeaders).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    const abortHandler = () => xhr.abort();
    params.signal?.addEventListener('abort', abortHandler, { once: true });

    xhr.ontimeout = () => {
      params.signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Upload timed out after 45 seconds. Please check your connection and retry.'));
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
      if (xhr.status === 413) {
        reject(new Error('Upload failed (413): file exceeded Vercel’s 4.5 MB payload limit. Configure BLOB_READ_WRITE_TOKEN for direct cloud uploads.'));
        return;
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
    if (params.projectId) form.append('projectId', params.projectId);
    if (params.title) form.append('title', params.title);
    xhr.send(form);
  });
}

async function readJsonSafe(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { error: text || `Request failed (${response.status})` };
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

  onPhaseChange?.('authorizing');
  onProgress?.(0, { percentage: 0, loadedBytes: 0, totalBytes: file.size });

  const authHeaders: Record<string, string> = {};
  if (headers.Authorization) authHeaders.Authorization = headers.Authorization;
  if (headers['X-Workspace-Id']) authHeaders['X-Workspace-Id'] = headers['X-Workspace-Id'];

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const isLocalhost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'].includes(window.location.hostname.toLowerCase());

  if (isLocalhost || (blobKnownUnavailable && file.size <= LEGACY_SERVERLESS_LIMIT)) {
    return uploadViaServerForm({
      file,
      projectId,
      title,
      authHeaders,
      signal,
      onPhaseChange,
      onProgress,
    });
  }

  let uploadTimedOut = false;
  try {
    onPhaseChange?.('uploading');
    const uploadController = new AbortController();
    const onCallerAbort = () => uploadController.abort();
    signal?.addEventListener('abort', onCallerAbort, { once: true });
    const uploadTimeoutId = window.setTimeout(() => {
      uploadTimedOut = true;
      uploadController.abort();
    }, DIRECT_UPLOAD_TIMEOUT_MS);

    let blob: { url: string; pathname: string };
    try {
      blob = await upload(`papers/${uploadId}-${safeName}`, file, {
        access: 'public',
        handleUploadUrl: '/api/papers/blob/token',
        headers: authHeaders,
        clientPayload: JSON.stringify({ uploadId, fileSize: file.size, projectId }),
        multipart: file.size > 4 * 1024 * 1024,
        abortSignal: uploadController.signal,
        onUploadProgress: (progressEvent) => {
          const pct = Math.min(100, Math.round(progressEvent.percentage));
          onProgress?.(pct, {
            percentage: pct,
            loadedBytes: progressEvent.loaded ?? Math.round((pct / 100) * file.size),
            totalBytes: progressEvent.total ?? file.size,
          });
        },
      });
    } finally {
      window.clearTimeout(uploadTimeoutId);
      signal?.removeEventListener('abort', onCallerAbort);
    }

    onPhaseChange?.('verifying');
    onProgress?.(100, { percentage: 100, loadedBytes: file.size, totalBytes: file.size });

    onPhaseChange?.('saving');
    const completeController = new AbortController();
    const onCompleteCallerAbort = () => completeController.abort();
    signal?.addEventListener('abort', onCompleteCallerAbort, { once: true });
    const completeTimeoutId = window.setTimeout(() => completeController.abort(), 25_000);

    let completeResponse: Response;
    try {
      completeResponse = await fetch('/api/papers/blob/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        signal: completeController.signal,
        body: JSON.stringify({
          uploadId,
          blobUrl: blob.url,
          blobPathname: blob.pathname,
          fileName: file.name,
          fileSize: file.size,
          title,
          projectId,
        }),
      });
    } finally {
      window.clearTimeout(completeTimeoutId);
      signal?.removeEventListener('abort', onCompleteCallerAbort);
    }

    const payload = await readJsonSafe(completeResponse);
    if (!completeResponse.ok) {
      throw new Error(payload?.error || `Document save/verification failed (${completeResponse.status}).`);
    }

    onPhaseChange?.(payload?.ocrPending ? 'processing' : 'completed');
    return payload as UploadPdfResult;
  } catch (err: any) {
    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }
    const message = String(err?.message || '');
    if (uploadTimedOut) {
      onPhaseChange?.('failed');
      throw new Error('Direct PDF upload timed out after 3 minutes. Check your connection and retry.');
    }
    if (err?.name === 'AbortError' || /request was aborted/i.test(message)) {
      onPhaseChange?.('failed');
      throw new Error('The connection to Vercel Blob was interrupted. Check your connection and retry the upload.');
    }

    const blobTokenUnavailable =
      message.includes('Failed to retrieve the client token') ||
      message.includes('not configured') ||
      message.includes('BLOB_READ_WRITE_TOKEN') ||
      message.includes('503') ||
      message.includes('404') ||
      message.includes('Failed to fetch');

    if (blobTokenUnavailable) {
      blobKnownUnavailable = true;
    }

    if (blobTokenUnavailable && (file.size <= LEGACY_SERVERLESS_LIMIT || isLocalhost)) {
      return uploadViaServerForm({
        file,
        projectId,
        title,
        authHeaders,
        signal,
        onPhaseChange,
        onProgress,
      });
    }

    onPhaseChange?.('failed');
    if (blobTokenUnavailable && file.size > LEGACY_SERVERLESS_LIMIT) {
      throw new Error(
        'PDFs larger than 4.4 MB require BLOB_READ_WRITE_TOKEN in Vercel Environment Variables (Storage → Blob).',
      );
    }
    throw err;
  }
}
