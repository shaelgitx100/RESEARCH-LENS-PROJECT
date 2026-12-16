import { PdfUploadChunk } from '../Models/PdfUploadChunk.js';

export function isValidVercelBlobUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith('.public.blob.vercel-storage.com') || host.endsWith('.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

export async function fetchPdfBufferFromUrl(_blobUrl: string): Promise<Buffer> {
  throw new Error('External Blob storage is disabled.');
}

export async function fetchPdfBufferFromPaper(paper: {
  pdfData?: unknown;
  blobUrl?: string | null;
  uploadId?: string | null;
  ownerId?: unknown;
}): Promise<Buffer | null> {
  if (paper.pdfData) {
    return Buffer.isBuffer(paper.pdfData)
      ? paper.pdfData
      : Buffer.from((paper.pdfData as any).buffer || (paper.pdfData as any));
  }
  if (paper.uploadId && paper.ownerId) {
    const chunks = await PdfUploadChunk.find({ uploadId: paper.uploadId, ownerId: paper.ownerId })
      .sort({ chunkIndex: 1 })
      .lean() as any[];
    if (!chunks.length) return null;
    const totalChunks = Number(chunks[0].totalChunks) || 0;
    if (chunks.length !== totalChunks || chunks.some((chunk, index) => chunk.chunkIndex !== index)) return null;
    return Buffer.concat(chunks.map((chunk) => Buffer.isBuffer(chunk.data)
      ? chunk.data
      : Buffer.from(chunk.data?.buffer || chunk.data)));
  }
  return null;
}

export async function verifyBlobObjectExists(_blobUrl: string): Promise<{ size: number; contentType: string; pathname: string } | null> {
  return null;
}

export async function deleteBlobSafely(_blobUrl?: string | null): Promise<void> {
  // Vercel Blob service removed; PDF binaries are stored in MongoDB.
}
