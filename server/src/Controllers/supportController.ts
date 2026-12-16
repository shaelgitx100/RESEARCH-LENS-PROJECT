import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  SupportConversation,
  type SupportAttachment,
} from '../Models/SupportConversation.js';
import { Notification } from '../Models/Notification.js';
import { User } from '../model/index.js';

export type SupportAuthRequest = Request & { userId?: string };

const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_MESSAGE = 3;

const createMessageSchema = z.object({
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters.').max(180),
  category: z.enum(SUPPORT_CATEGORIES).default('General Inquiry'),
  priority: z.enum(SUPPORT_PRIORITIES).default('Normal'),
  message: z.string().trim().min(5, 'Message must be at least 5 characters.').max(5000),
});

const replySchema = z.object({
  message: z.string().trim().min(1, 'Reply message cannot be empty.').max(5000),
});

const statusSchema = z.object({
  status: z.enum(SUPPORT_STATUSES),
});

const prioritySchema = z.object({
  priority: z.enum(SUPPORT_PRIORITIES),
});

const internalNoteSchema = z.object({
  note: z.string().trim().min(1, 'Note cannot be empty.').max(2000),
});

export function extractUploadedAttachments(req: Request): SupportAttachment[] {
  const files = (req as Request & { files?: Express.Multer.File[] }).files;
  if (!Array.isArray(files) || files.length === 0) return [];
  if (files.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new Error(`You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`);
  }

  return files.map((file) => {
    if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(file.mimetype)) {
      throw new Error(`Unsupported file type "${file.mimetype}". Allowed: PNG, JPEG, WEBP, PDF, TXT.`);
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error(`Attachment "${file.originalname}" exceeds the 2 MB limit.`);
    }
    const safeName = file.originalname.replace(/[^\w.\-() ]+/g, '_').slice(0, 180) || 'attachment';
    const base64 = file.buffer.toString('base64');
    return {
      filename: safeName,
      mimeType: file.mimetype,
      size: file.size,
      dataUrl: `data:${file.mimetype};base64,${base64}`,
    };
  });
}

function serializeForUser(conv: any) {
  const { internalNotes: _omitted, ...rest } = conv;
  return {
    ...rest,
    id: String(conv._id),
  };
}

function serializeForAdmin(conv: any) {
  const userObj = conv.userId && typeof conv.userId === 'object' ? conv.userId : null;
  return {
    ...conv,
    id: String(conv._id),
    userId: userObj ? String(userObj._id) : String(conv.userId),
    user: userObj
      ? {
          id: String(userObj._id),
          name: userObj.name || 'Researcher',
          email: userObj.email || '',
          role: userObj.role || 'researcher',
        }
      : undefined,
  };
}

function ensureValidObjectId(id: string, res: Response): boolean {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return false;
  }
  return true;
}

export async function createUserSupportMessage(req: SupportAuthRequest, res: Response) {
  let attachments: SupportAttachment[] = [];
  try {
    attachments = extractUploadedAttachments(req);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Invalid attachment.' });
  }

  const parsed = createMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid support message payload.' });
  }

  const user = (await User.findById(req.userId!).select('name email role').lean()) as any;
  if (!user) return res.status(401).json({ error: 'User account not found.' });

  const conversation = await SupportConversation.create({
    userId: req.userId!,
    subject: parsed.data.subject,
    category: parsed.data.category,
    priority: parsed.data.priority,
    status: 'New',
    isReadByAdmin: false,
    isReadByUser: true,
    messages: [
      {
        senderId: req.userId!,
        senderRole: 'user',
        senderName: user.name || user.email || 'Researcher',
        message: parsed.data.message,
        attachments,
        createdAt: new Date(),
        readAt: null,
      },
    ],
  });

  // Notify administrators of new incoming support message (non-blocking).
  void User.find({ role: 'admin' })
    .select('_id')
    .lean()
    .then((admins: any[]) =>
      Promise.all(
        admins.map((admin) =>
          Notification.create({
            ownerId: admin._id,
            type: 'projectUpdated',
            message: `New support message from ${user.name || user.email}: "${parsed.data.subject}"`,
            link: 'Admin panel',
          }),
        ),
      ),
    )
    .catch(() => undefined);

  return res.status(201).json({ conversation: serializeForUser(conversation.toObject()) });
}

export async function listUserSupportMessages(req: SupportAuthRequest, res: Response) {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const filter: Record<string, unknown> = { userId: req.userId! };
  if (statusFilter === 'Open') {
    filter.status = { $in: ['New', 'In Progress', 'Awaiting User'] };
  } else if ((SUPPORT_STATUSES as readonly string[]).includes(statusFilter)) {
    filter.status = statusFilter;
  }

  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ subject: regex }, { 'messages.message': regex }];
  }

  const [items, unreadCount] = await Promise.all([
    SupportConversation.find(filter)
      .select('-internalNotes')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean(),
    SupportConversation.countDocuments({ userId: req.userId!, isReadByUser: false }),
  ]);

  return res.json({
    conversations: items.map(serializeForUser),
    unreadCount,
  });
}

export async function getUserSupportConversation(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const conv = await SupportConversation.findById(id).select('-internalNotes');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (String(conv.userId) !== String(req.userId)) {
    return res.status(403).json({ error: 'You do not have permission to view this conversation.' });
  }

  let modified = false;
  if (!conv.isReadByUser) {
    conv.isReadByUser = true;
    modified = true;
  }
  const now = new Date();
  for (const msg of conv.messages) {
    if (msg.senderRole === 'admin' && !msg.readAt) {
      msg.readAt = now;
      modified = true;
    }
  }
  if (modified) await conv.save();

  return res.json({ conversation: serializeForUser(conv.toObject()) });
}

export async function replyUserSupportConversation(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  let attachments: SupportAttachment[] = [];
  try {
    attachments = extractUploadedAttachments(req);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Invalid attachment.' });
  }

  const parsed = replySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Reply message is required.' });
  }

  const conv = await SupportConversation.findById(id).select('-internalNotes');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (String(conv.userId) !== String(req.userId)) {
    return res.status(403).json({ error: 'You do not have permission to reply to this conversation.' });
  }

  const user = (await User.findById(req.userId!).select('name email').lean()) as any;
  conv.messages.push({
    senderId: new mongoose.Types.ObjectId(req.userId!),
    senderRole: 'user',
    senderName: user?.name || user?.email || 'Researcher',
    message: parsed.data.message,
    attachments,
    createdAt: new Date(),
    readAt: null,
  });

  conv.isReadByAdmin = false;
  conv.isReadByUser = true;
  if (conv.status === 'Awaiting User' || conv.status === 'Resolved' || conv.status === 'Closed') {
    conv.status = 'In Progress';
    conv.resolvedAt = null;
  }

  await conv.save();
  return res.status(201).json({ conversation: serializeForUser(conv.toObject()) });
}

export async function deleteUserSupportMessage(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  const messageId = String(req.params.messageId || '');
  if (!ensureValidObjectId(id, res)) return;
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return res.status(400).json({ error: 'Invalid message ID.' });
  }

  const conv = await SupportConversation.findById(id).select('-internalNotes');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (String(conv.userId) !== String(req.userId)) {
    return res.status(403).json({ error: 'You do not have permission to edit this conversation.' });
  }

  const message = conv.messages.find((item) => String(item._id) === messageId);
  if (!message) return res.status(404).json({ error: 'Message not found.' });
  if (message.senderRole !== 'user' || String(message.senderId) !== String(req.userId)) {
    return res.status(403).json({ error: 'You can only delete messages you sent.' });
  }

  conv.messages = conv.messages.filter((item) => String(item._id) !== messageId);
  await conv.save();
  return res.json({ conversation: serializeForUser(conv.toObject()) });
}

export async function markUserSupportRead(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const conv = await SupportConversation.findById(id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (String(conv.userId) !== String(req.userId)) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  conv.isReadByUser = true;
  await conv.save();
  return res.json({ ok: true });
}

async function computeAdminStatistics() {
  const [total, newCount, unread, inProgress, urgent, resolved] = await Promise.all([
    SupportConversation.countDocuments({}),
    SupportConversation.countDocuments({ status: 'New' }),
    SupportConversation.countDocuments({ isReadByAdmin: false }),
    SupportConversation.countDocuments({ status: 'In Progress' }),
    SupportConversation.countDocuments({ priority: 'Urgent', status: { $nin: ['Resolved', 'Closed'] } }),
    SupportConversation.countDocuments({ status: { $in: ['Resolved', 'Closed'] } }),
  ]);
  return { total, newCount, unread, inProgress, urgent, resolved };
}

export async function getAdminSupportStatistics(_req: SupportAuthRequest, res: Response) {
  const statistics = await computeAdminStatistics();
  return res.json({ statistics });
}

export async function listAdminSupportMessages(req: SupportAuthRequest, res: Response) {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const sort = req.query.sort === 'oldest' ? 1 : -1;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(50, Math.max(5, Number.parseInt(String(req.query.limit || '15'), 10) || 15));

  const filter: Record<string, unknown> = {};
  if ((SUPPORT_CATEGORIES as readonly string[]).includes(category)) filter.category = category;
  if ((SUPPORT_PRIORITIES as readonly string[]).includes(priority)) filter.priority = priority;
  if ((SUPPORT_STATUSES as readonly string[]).includes(status)) filter.status = status;

  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matchingUsers = await User.find({ $or: [{ name: regex }, { email: regex }] })
      .select('_id')
      .lean();
    const userIds = matchingUsers.map((u: any) => u._id);
    filter.$or = [
      { subject: regex },
      { 'messages.message': regex },
      ...(userIds.length > 0 ? [{ userId: { $in: userIds } }] : []),
    ];
  }

  const [items, totalMatching, statistics] = await Promise.all([
    SupportConversation.find(filter)
      .populate('userId', 'name email role')
      .sort({ updatedAt: sort })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    SupportConversation.countDocuments(filter),
    computeAdminStatistics(),
  ]);

  return res.json({
    conversations: items.map(serializeForAdmin),
    pagination: {
      page,
      limit,
      total: totalMatching,
      totalPages: Math.max(1, Math.ceil(totalMatching / limit)),
    },
    statistics,
  });
}

export async function getAdminSupportConversation(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  let modified = false;
  if (!conv.isReadByAdmin) {
    conv.isReadByAdmin = true;
    modified = true;
  }
  const now = new Date();
  for (const msg of conv.messages) {
    if (msg.senderRole === 'user' && !msg.readAt) {
      msg.readAt = now;
      modified = true;
    }
  }
  if (modified) await conv.save();

  return res.json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function replyAdminSupportConversation(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const parsed = replySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Reply message is required.' });
  }

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const admin = (await User.findById(req.userId!).select('name email').lean()) as any;
  conv.messages.push({
    senderId: new mongoose.Types.ObjectId(req.userId!),
    senderRole: 'admin',
    senderName: admin?.name || 'ResearchLens Admin',
    message: parsed.data.message,
    attachments: [],
    createdAt: new Date(),
    readAt: null,
  });

  conv.assignedAdminId = new mongoose.Types.ObjectId(req.userId!);
  conv.isReadByAdmin = true;
  conv.isReadByUser = false;
  if (conv.status === 'New' || conv.status === 'In Progress') {
    conv.status = 'Awaiting User';
  }

  await conv.save();

  // Notify user of administrator reply (non-blocking).
  const targetUserId = (conv.userId as any)?._id || conv.userId;
  void Notification.create({
    ownerId: targetUserId,
    type: 'projectUpdated',
    message: `Administrator replied to "${conv.subject}"`,
    link: 'Contact Admin',
  }).catch(() => undefined);

  return res.status(201).json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function deleteAdminSupportMessage(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  const messageId = String(req.params.messageId || '');
  if (!ensureValidObjectId(id, res)) return;
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return res.status(400).json({ error: 'Invalid message ID.' });
  }

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!conv.messages.some((item) => String(item._id) === messageId)) {
    return res.status(404).json({ error: 'Message not found.' });
  }

  conv.messages = conv.messages.filter((item) => String(item._id) !== messageId);
  await conv.save();
  return res.json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function addAdminInternalNote(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const parsed = internalNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Note is required.' });
  }

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const admin = (await User.findById(req.userId!).select('name email').lean()) as any;
  conv.internalNotes.push({
    authorId: new mongoose.Types.ObjectId(req.userId!),
    authorName: admin?.name || admin?.email || 'Admin',
    note: parsed.data.note,
    createdAt: new Date(),
  });

  await conv.save();
  return res.status(201).json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function updateAdminSupportStatus(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid status value.' });
  }

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  conv.status = parsed.data.status;
  conv.resolvedAt = parsed.data.status === 'Resolved' || parsed.data.status === 'Closed' ? new Date() : null;
  await conv.save();

  return res.json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function updateAdminSupportPriority(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const parsed = prioritySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid priority value.' });
  }

  const conv = await SupportConversation.findById(id).populate('userId', 'name email role');
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  conv.priority = parsed.data.priority;
  await conv.save();

  return res.json({ conversation: serializeForAdmin(conv.toObject()) });
}

export async function markAdminSupportRead(req: SupportAuthRequest, res: Response) {
  const id = String(req.params.id || '');
  if (!ensureValidObjectId(id, res)) return;

  const conv = await SupportConversation.findById(id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  conv.isReadByAdmin = true;
  await conv.save();
  return res.json({ ok: true });
}
