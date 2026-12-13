import { describe, expect, it, vi } from 'vitest';
import {
  deleteBlobSafely,
  fetchPdfBufferFromPaper,
  isValidVercelBlobUrl,
} from '../Services/blobPdfService.js';

describe('Vercel Blob PDF service', () => {
  it('accepts trusted Vercel Blob HTTPS URLs and rejects untrusted URLs', () => {
    expect(
      isValidVercelBlobUrl('https://abc123.public.blob.vercel-storage.com/papers/study-xyz.pdf'),
    ).toBe(true);
    expect(
      isValidVercelBlobUrl('https://abc123.blob.vercel-storage.com/papers/study-xyz.pdf'),
    ).toBe(true);
    expect(isValidVercelBlobUrl('http://abc123.public.blob.vercel-storage.com/paper.pdf')).toBe(false);
    expect(isValidVercelBlobUrl('https://evil.example.com/paper.pdf')).toBe(false);
    expect(isValidVercelBlobUrl('not-a-url')).toBe(false);
  });

  it('returns stored Buffer when paper.pdfData is present', async () => {
    const sample = Buffer.from('%PDF-1.4 sample');
    const result = await fetchPdfBufferFromPaper({ pdfData: sample });
    expect(result).toBeInstanceOf(Buffer);
    expect(result?.toString()).toBe('%PDF-1.4 sample');
  });

  it('returns null when neither pdfData nor a valid blobUrl is present', async () => {
    await expect(fetchPdfBufferFromPaper({})).resolves.toBeNull();
    await expect(fetchPdfBufferFromPaper({ blobUrl: 'https://evil.example.com/x.pdf' })).resolves.toBeNull();
  });

  it('does not throw when deleteBlobSafely is called with missing token or invalid URL', async () => {
    const prev = process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await expect(deleteBlobSafely('https://abc123.public.blob.vercel-storage.com/a.pdf')).resolves.toBeUndefined();
    await expect(deleteBlobSafely('https://evil.example.com/a.pdf')).resolves.toBeUndefined();
    if (prev !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prev;
  });
});

describe('PendingRegistration & Email OTP security invariants', () => {
  it('validates PendingRegistration schema fields and TTL index', async () => {
    const { PendingRegistration } = await import('../Models/PendingRegistration.js');
    const schemaPaths = PendingRegistration.schema.paths;
    expect(schemaPaths.email).toBeDefined();
    expect(schemaPaths.otpHash).toBeDefined();
    expect(schemaPaths.otpExpiresAt).toBeDefined();
    expect(schemaPaths.otpAttempts).toBeDefined();
    expect(schemaPaths.resendCount).toBeDefined();
    expect(schemaPaths.lastOtpSentAt).toBeDefined();

    const indexes = PendingRegistration.schema.indexes();
    const hasTtl = indexes.some(([fields, opts]) => fields.otpExpiresAt === 1 && opts?.expireAfterSeconds === 0);
    expect(hasTtl).toBe(true);
  });

  it('exposes sendRegistrationOtpEmail helper', async () => {
    const emailService = await import('../Services/emailService.js');
    expect(typeof emailService.sendRegistrationOtpEmail).toBe('function');
  });
});
