import { del, get, head } from '@vercel/blob';
import { PdfUploadChunk } from '../Models/PdfUploadChunk.js';

const MAX_PDF_BYTES = 25 * 1024 * 1024;

export function isValidVercelBlobUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    return (
      parsed.protocol === 'https:' &&
      host.endsWith('.blob.vercel-storage.com')
    );
  } catch {
    return false;
  }
}

async function fetchPrivateBlobBuffer(
  blobLocation: string,
): Promise<Buffer> {
  if (!blobLocation.trim()) {
    throw new Error('The PDF Blob location is missing.');
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN;

  if (!token) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured.');
  }

  const result = await get(blobLocation, {
    access: 'private',
    token,
    ...(process.env.BLOB_STORE_ID ? { storeId: process.env.BLOB_STORE_ID } : {}),
    useCache: false,
  });

  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error('The private PDF was not found in Vercel Blob.');
  }

  if (result.blob.size > MAX_PDF_BYTES) {
    throw new Error('The stored PDF exceeds the permitted size.');
  }

  const reader = result.stream.getReader();
  const buffers: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;
      if (!value) continue;

      const chunk = Buffer.from(value);
      totalBytes += chunk.length;

      if (totalBytes > MAX_PDF_BYTES) {
        await reader.cancel();
        throw new Error('The downloaded PDF exceeds the permitted size.');
      }

      buffers.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new Error('The stored PDF is empty.');
  }

  return Buffer.concat(buffers, totalBytes);
}

export async function fetchPdfBufferFromUrl(
  blobUrl: string,
): Promise<Buffer> {
  if (!isValidVercelBlobUrl(blobUrl)) {
    throw new Error('Invalid Vercel Blob PDF URL.');
  }

  return fetchPrivateBlobBuffer(blobUrl);
}

export async function fetchPdfBufferFromPaper(paper: {
  pdfData?: unknown;
  blobUrl?: string | null;
  blobPathname?: string | null;
  uploadId?: string | null;
  ownerId?: unknown;
}): Promise<Buffer | null> {
  // Prefer the stored Blob object when a Blob location exists.
  if (paper.blobUrl || paper.blobPathname) {
    if (paper.blobUrl) {
      return fetchPdfBufferFromUrl(paper.blobUrl);
    }

    return fetchPrivateBlobBuffer(paper.blobPathname!);
  }

  // Preserve compatibility with existing MongoDB PDF records.
  if (paper.pdfData) {
    if (Buffer.isBuffer(paper.pdfData)) {
      return paper.pdfData;
    }

    const value = paper.pdfData as any;

    return Buffer.from(value.buffer || value);
  }

  // Preserve compatibility with existing chunk-upload records.
  if (paper.uploadId && paper.ownerId) {
    const chunks = await PdfUploadChunk.find({
      uploadId: paper.uploadId,
      ownerId: paper.ownerId,
    })
      .sort({ chunkIndex: 1 })
      .lean() as any[];

    if (!chunks.length) return null;

    const totalChunks = Number(chunks[0].totalChunks) || 0;

    if (
      chunks.length !== totalChunks ||
      chunks.some((chunk, index) => chunk.chunkIndex !== index)
    ) {
      return null;
    }

    const buffers = chunks.map((chunk) =>
      Buffer.isBuffer(chunk.data)
        ? chunk.data
        : Buffer.from(chunk.data?.buffer || chunk.data),
    );

    return Buffer.concat(buffers);
  }

  return null;
}

export async function verifyBlobPdfHeader(blobLocation: string): Promise<void> {
  if (!blobLocation.trim()) {
    throw new Error('The PDF Blob location is missing.');
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured.');
  }

  const result = await get(blobLocation, {
    access: 'private',
    token,
    ...(process.env.BLOB_STORE_ID ? { storeId: process.env.BLOB_STORE_ID } : {}),
    useCache: false,
  });

  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error('The private PDF was not found in Vercel Blob.');
  }

  const reader = result.stream.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (totalBytes < 1024) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const chunk = Buffer.from(value);
      chunks.push(chunk);
      totalBytes += chunk.length;
    }
    await reader.cancel().catch(() => {});
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new Error('The stored PDF is empty.');
  }

  const headerSlice = Buffer.concat(chunks, totalBytes).subarray(0, 1024).toString('latin1');
  if (!headerSlice.includes('%PDF-')) {
    throw new Error('Invalid file signature. Only valid PDF documents are supported.');
  }
}

export async function verifyBlobObjectExists(
  blobUrl: string,
): Promise<{
  size: number;
  contentType: string;
  pathname: string;
} | null> {
  if (!isValidVercelBlobUrl(blobUrl)) {
    return null;
  }

  try {
    const result = await head(blobUrl, {
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });

    return {
      size: result.size,
      contentType: result.contentType,
      pathname: result.pathname,
    };
  } catch (error) {
    console.error(
      '[Vercel Blob] Could not verify PDF object:',
      error instanceof Error ? error.message : String(error),
    );

    return null;
  }
}

export async function deleteBlobSafely(
  blobUrl?: string | null,
): Promise<void> {
  if (!blobUrl || !isValidVercelBlobUrl(blobUrl)) {
    return;
  }

  try {
    await del(blobUrl, {
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
  } catch (error) {
    // Do not let a temporary Blob deletion failure break paper deletion.
    console.error(
      '[Vercel Blob] PDF cleanup failed:',
      error instanceof Error ? error.message : String(error),
    );
  }
}