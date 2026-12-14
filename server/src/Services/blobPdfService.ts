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
}): Promise<Buffer | null> {
  if (paper.pdfData) {
    return Buffer.isBuffer(paper.pdfData)
      ? paper.pdfData
      : Buffer.from((paper.pdfData as any).buffer || (paper.pdfData as any));
  }
  return null;
}

export async function verifyBlobObjectExists(_blobUrl: string): Promise<{ size: number; contentType: string; pathname: string } | null> {
  return null;
}

export async function deleteBlobSafely(_blobUrl?: string | null): Promise<void> {
  // Vercel Blob service removed; PDF binaries are stored in MongoDB.
}
