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
  if (
    file.type !== 'application/pdf' &&
    !file.name.toLowerCase().endsWith('.pdf')
  ) {
    throw new Error('Only PDF files (.pdf) are supported.');
  }

  if (file.size === 0) {
    throw new Error('The selected PDF file is empty.');
  }

  if (file.size > MAX_PDF_BYTES) {
    throw new Error('This PDF exceeds the 25 MB maximum upload limit.');
  }

  if (signal?.aborted) {
    throw new Error('Upload cancelled.');
  }

  const uploadId =
    providedUploadId ||
    (typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const authHeaders: Record<string, string> = {};

  if (headers.Authorization) {
    authHeaders.Authorization = headers.Authorization;
  }

  if (headers['X-Workspace-Id']) {
    authHeaders['X-Workspace-Id'] = headers['X-Workspace-Id'];
  }

  try {
    // 1. Request permission to upload directly to private Vercel Blob.
    onPhaseChange?.('authorizing');
    onProgress?.(0, {
      percentage: 0,
      loadedBytes: 0,
      totalBytes: file.size,
    });

    const authorization = await postUploadJson(
      '/api/papers/upload/authorize',
      {
        uploadId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: 'application/pdf',
        title,
        projectId,
      },
      authHeaders,
      signal,
    );

    if (
      !authorization?.paperId ||
      !authorization?.pathname ||
      !authorization?.presignedUrl
    ) {
      throw new Error(
        'The server returned an incomplete private PDF upload authorization.',
      );
    }

    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    // 2. Upload the original PDF directly to private Vercel Blob.
    onPhaseChange?.('uploading');

    await uploadPdfToBlob({
      file,
      presignedUrl: authorization.presignedUrl,
      signal,
      onProgress,
    });

    onProgress?.(100, {
      percentage: 100,
      loadedBytes: file.size,
      totalBytes: file.size,
    });

    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    // 3. Ask the backend to verify the Blob and start PDF processing.
    onPhaseChange?.('verifying');

    const result = await postUploadJson(
      '/api/papers/upload/complete',
      {
        uploadId,
        paperId: authorization.paperId,
      },
      authHeaders,
      signal,
    );

    if (!result?.paper) {
      throw new Error(
        'The PDF was uploaded, but the server did not return the saved paper.',
      );
    }

    onPhaseChange?.(
      result.ocrPending || result.extractionPending
        ? 'processing'
        : 'completed',
    );

    return result as UploadPdfResult;
  } catch (error: any) {
    onPhaseChange?.('failed');

    if (signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    throw error;
  }
}

