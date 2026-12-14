import { del, head } from '@vercel/blob';

const ALLOWED_BLOB_HOST_SUFFIXES = ['.public.blob.vercel-storage.com', '.blob.vercel-storage.com'];

export function isValidVercelBlobUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_BLOB_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export async function fetchPdfBufferFromUrl(blobUrl: string): Promise<Buffer> {
  if (!isValidVercelBlobUrl(blobUrl)) {
    throw new Error('Invalid or untrusted Blob storage URL.');
  }

  const headers: Record<string, string> = {};
  if (process.env.BLOB_READ_WRITE_TOKEN && !blobUrl.includes('.public.blob.vercel-storage.com')) {
    headers.Authorization = `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`;
  }

  const response = await fetch(blobUrl, { headers, signal: AbortSignal.timeout(25_000) });
  if (!response.ok) {
    throw new Error(`Could not retrieve stored PDF from Blob storage (${response.status}).`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function fetchPdfBufferFromPaper(paper: {
  pdfData?: unknown;
  blobUrl?: string | null;
}): Promise<Buffer | null> {
  if (paper.pdfData) {
    return Buffer.isBuffer(paper.pdfData)
      ? paper.pdfData
      : Buffer.from((paper.pdfData as any).buffer || (paper.pdfData as any));
  }
  if (paper.blobUrl && isValidVercelBlobUrl(paper.blobUrl)) {
    return fetchPdfBufferFromUrl(paper.blobUrl);
  }
  return null;
}

export async function verifyBlobObjectExists(blobUrl: string): Promise<{ size: number; contentType: string; pathname: string } | null> {
  if (!isValidVercelBlobUrl(blobUrl) || !process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const meta = await head(blobUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
    return {
      size: meta.size,
      contentType: meta.contentType,
      pathname: meta.pathname,
    };
  } catch {
    return null;
  }
}

export async function deleteBlobSafely(blobUrl?: string | null): Promise<void> {
  if (!blobUrl || !process.env.BLOB_READ_WRITE_TOKEN || !isValidVercelBlobUrl(blobUrl)) return;
  try {
    await del(blobUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
  } catch (err) {
    console.warn('[Blob] Failed to delete blob object:', err);
  }
}
