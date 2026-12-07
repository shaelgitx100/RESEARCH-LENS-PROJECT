import { describe, expect, it, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import {
  createUserSupportMessage,
  getUserSupportConversation,
  getAdminSupportConversation,
  replyAdminSupportConversation,
  addAdminInternalNote,
  extractUploadedAttachments,
} from '../Controllers/supportController.js';
import { SupportConversation } from '../Models/SupportConversation.js';
import { User } from '../model/index.js';
import { Notification } from '../Models/Notification.js';

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Support Messaging & Admin Support Center', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates attachment MIME type and size limits', () => {
    expect(() =>
      extractUploadedAttachments({
        files: [
          {
            originalname: 'script.exe',
            mimetype: 'application/x-msdownload',
            size: 100,
            buffer: Buffer.from('x'),
          },
        ],
      } as any),
    ).toThrow(/Unsupported file type/);

    expect(() =>
      extractUploadedAttachments({
        files: [
          {
            originalname: 'huge.png',
            mimetype: 'image/png',
            size: 3 * 1024 * 1024,
            buffer: Buffer.alloc(10),
          },
        ],
      } as any),
    ).toThrow(/exceeds the 2 MB limit/);

    const valid = extractUploadedAttachments({
      files: [
        {
          originalname: 'bug-screenshot.png',
          mimetype: 'image/png',
          size: 4,
          buffer: Buffer.from('test'),
        },
      ],
    } as any);
    expect(valid).toHaveLength(1);
    expect(valid[0].filename).toBe('bug-screenshot.png');
    expect(valid[0].dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('rejects invalid conversation ObjectIds with 400', async () => {
    const res = mockRes();
    await getUserSupportConversation({ userId: 'u1', params: { id: 'not-an-object-id' } } as any, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/Invalid conversation ID/);
  });

  it('blocks a user from viewing another user’s private conversation (403)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const attackerId = new mongoose.Types.ObjectId();
    const convId = new mongoose.Types.ObjectId();

    vi.spyOn(SupportConversation, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: convId,
        userId: ownerId,
        subject: 'Private issue',
        messages: [],
      }),
    } as any);

    const res = mockRes();
    await getUserSupportConversation({ userId: String(attackerId), params: { id: String(convId) } } as any, res);
    expect(res.statusCode).toBe(403);
  });

  it('strips internalNotes from user conversation responses and creates messages cleanly', async () => {
    const userId = new mongoose.Types.ObjectId();
    const convId = new mongoose.Types.ObjectId();

    vi.spyOn(User, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: userId, name: 'Ada Lovelace', email: 'ada@example.com', role: 'researcher' }),
      }),
    } as any);
    vi.spyOn(User, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
    } as any);

    vi.spyOn(SupportConversation, 'create').mockResolvedValue({
      toObject: () => ({
        _id: convId,
        userId,
        subject: 'PDF upload fails',
        category: 'Bug Report',
        priority: 'High',
        status: 'New',
        internalNotes: [{ note: 'Secret admin note' }],
        messages: [{ senderId: userId, senderRole: 'user', senderName: 'Ada Lovelace', message: 'Cannot upload scanned PDF.' }],
      }),
    } as any);

    const res = mockRes();
    await createUserSupportMessage(
      {
        userId: String(userId),
        body: {
          subject: 'PDF upload fails',
          category: 'Bug Report',
          priority: 'High',
          message: 'Cannot upload scanned PDF.',
        },
      } as any,
      res,
    );

    expect(res.statusCode).toBe(201);
    expect(res.body.conversation.id).toBe(String(convId));
    expect(res.body.conversation.internalNotes).toBeUndefined();
  });

  it('allows admin to reply, sets Awaiting User, and keeps internalNotes visible only to admin', async () => {
    const userId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const convId = new mongoose.Types.ObjectId();

    const doc: any = {
      _id: convId,
      userId: { _id: userId, name: 'Ada Lovelace', email: 'ada@example.com', role: 'researcher' },
      subject: 'PDF upload fails',
      category: 'Bug Report',
      priority: 'High',
      status: 'New',
      isReadByAdmin: false,
      isReadByUser: true,
      messages: [],
      internalNotes: [],
      save: vi.fn().mockResolvedValue(undefined),
      toObject() {
        return { ...this };
      },
    };

    vi.spyOn(SupportConversation, 'findById').mockReturnValue({
      populate: vi.fn().mockResolvedValue(doc),
    } as any);
    vi.spyOn(User, 'findById').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: adminId, name: 'Admin Root', email: 'admin@researchlens.app' }),
      }),
    } as any);
    vi.spyOn(Notification, 'create').mockResolvedValue({} as any);

    const replyRes = mockRes();
    await replyAdminSupportConversation(
      { userId: String(adminId), params: { id: String(convId) }, body: { message: 'We fixed the OCR worker.' } } as any,
      replyRes,
    );
    expect(replyRes.statusCode).toBe(201);
    expect(doc.status).toBe('Awaiting User');
    expect(doc.isReadByUser).toBe(false);

    const noteRes = mockRes();
    await addAdminInternalNote(
      { userId: String(adminId), params: { id: String(convId) }, body: { note: 'Escalated to infra team.' } } as any,
      noteRes,
    );
    expect(noteRes.statusCode).toBe(201);
    expect(noteRes.body.conversation.internalNotes).toHaveLength(1);

    const adminGetRes = mockRes();
    await getAdminSupportConversation({ userId: String(adminId), params: { id: String(convId) } } as any, adminGetRes);
    expect(adminGetRes.statusCode).toBe(200);
    expect(adminGetRes.body.conversation.internalNotes).toHaveLength(1);
  });
});
