import { upload } from '@vercel/blob/client';

export type PdfUploadPhase = 'idle' | 'uploading' | 'processing' | 'completed' | 'failed';

export interface UploadPdfOptions {
  file: File;
  projectId?: string;
  title?: string;
  headers: Record<string, string>;
  signal?: AbortSignal;
  onPhaseChange?: (phase: PdfUploadPhase) => void;
  onProgress?: (percentage: number) => void;
}

export interface UploadPdfResult {
  paper: any;
  characters: number;
  pages: number;
  ocrApplied?: boolean;
}

const MAX_PDF_BYTES = 50 * 1024 * 1024;
const LEGACY_SERVERLESS_LIMIT = 4.4 * 1024 * 1024;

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
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('This PDF exceeds the 50 MB maximum upload limit.');
  }

  onPhaseChange?.('uploading');
  onProgress?.(0);

  const authHeaders: Record<string, string> = {};
  if (headers.Authorization) authHeaders.Authorization = headers.Authorization;
  if (headers['X-Workspace-Id']) authHeaders['X-Workspace-Id'] = headers['X-Workspace-Id'];

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

  try {
    const blob = await upload(`papers/${Date.now()}-${safeName}`, file, {
      access: 'public',
      handleUploadUrl: '/api/papers/blob/token',
      headers: authHeaders,
      clientPayload: JSON.stringify({ fileSize: file.size, projectId }),
      multipart: file.size > 4 * 1024 * 1024,
      abortSignal: signal,
      onUploadProgress: (progressEvent) => {
        onProgress?.(Math.min(100, Math.round(progressEvent.percentage)));
      },
    });

    onPhaseChange?.('processing');
    onProgress?.(100);

    const completeResponse = await fetch('/api/papers/blob/complete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      signal,
      body: JSON.stringify({
        blobUrl: blob.url,
        blobPathname: blob.pathname,
        fileName: file.name,
        fileSize: file.size,
        title,
        projectId,
      }),
    });

    const payload = await readJsonSafe(completeResponse);
    if (!completeResponse.ok) {
      throw new Error(payload?.error || `PDF processing failed (${completeResponse.status}).`);
    }

    onPhaseChange?.('completed');
    return payload as UploadPdfResult;
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw new Error('Upload cancelled.');
    }

    const message = String(err?.message || '');
    const blobUnconfigured =
      message.includes('not configured') ||
      message.includes('BLOB_READ_WRITE_TOKEN') ||
      message.includes('503');

    // Local development fallback when Blob storage is not configured and file fits within 4.4 MB.
    if (blobUnconfigured && file.size <= LEGACY_SERVERLESS_LIMIT) {
      onPhaseChange?.('processing');
      const form = new FormData();
      form.append('file', file);
      if (projectId) form.append('projectId', projectId);
      if (title) form.append('title', title);

      const fallbackResponse = await fetch('/api/papers/upload', {
        method: 'POST',
        headers: authHeaders,
        signal,
        body: form,
      });
      if (fallbackResponse.status === 413) {
        throw new Error('Upload failed: file exceeded the server payload limit. Configure BLOB_READ_WRITE_TOKEN for direct cloud uploads.');
      }
      const fallbackPayload = await readJsonSafe(fallbackResponse);
      if (!fallbackResponse.ok) {
        throw new Error(fallbackPayload?.error || `PDF upload failed (${fallbackResponse.status}).`);
      }
      onPhaseChange?.('completed');
      onProgress?.(100);
      return fallbackPayload as UploadPdfResult;
    }

    onPhaseChange?.('failed');
    throw err;
  }
}
