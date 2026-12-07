import mongoose, { Schema, type Document, type Types } from 'mongoose';

export const SUPPORT_CATEGORIES = [
  'General Inquiry',
  'Technical Issue',
  'Bug Report',
  'Complaint',
  'Feature Request',
  'Account & Security',
  'Other',
] as const;

export const SUPPORT_PRIORITIES = ['Normal', 'High', 'Urgent'] as const;

export const SUPPORT_STATUSES = [
  'New',
  'In Progress',
  'Awaiting User',
  'Resolved',
  'Closed',
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export interface SupportAttachment {
  filename: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface ConversationMessage {
  _id?: Types.ObjectId;
  senderId: Types.ObjectId;
  senderRole: 'user' | 'admin';
  senderName: string;
  message: string;
  attachments: SupportAttachment[];
  createdAt: Date;
  readAt?: Date | null;
}

export interface InternalAdminNote {
  _id?: Types.ObjectId;
  authorId: Types.ObjectId;
  authorName: string;
  note: string;
  createdAt: Date;
}

export interface SupportConversationDocument extends Document {
  userId: Types.ObjectId;
  subject: string;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  messages: ConversationMessage[];
  internalNotes: InternalAdminNote[];
  assignedAdminId?: Types.ObjectId | null;
  isReadByAdmin: boolean;
  isReadByUser: boolean;
  resolvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<SupportAttachment>(
  {
    filename: { type: String, required: true, trim: true, maxlength: 180 },
    mimeType: { type: String, required: true, trim: true, maxlength: 100 },
    size: { type: Number, required: true, min: 0, max: 2 * 1024 * 1024 },
    dataUrl: { type: String, required: true },
  },
  { _id: false },
);

const ConversationMessageSchema = new Schema<ConversationMessage>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['user', 'admin'], required: true },
    senderName: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    attachments: { type: [AttachmentSchema], default: [] },
    createdAt: { type: Date, default: Date.now },
    readAt: { type: Date, default: null },
  },
  { _id: true },
);

const InternalAdminNoteSchema = new Schema<InternalAdminNote>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    note: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const SupportConversationSchema = new Schema<SupportConversationDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, enum: SUPPORT_CATEGORIES, required: true, default: 'General Inquiry' },
    priority: { type: String, enum: SUPPORT_PRIORITIES, required: true, default: 'Normal' },
    status: { type: String, enum: SUPPORT_STATUSES, required: true, default: 'New', index: true },
    messages: { type: [ConversationMessageSchema], default: [] },
    internalNotes: { type: [InternalAdminNoteSchema], default: [] },
    assignedAdminId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isReadByAdmin: { type: Boolean, default: false, index: true },
    isReadByUser: { type: Boolean, default: true, index: true },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

SupportConversationSchema.index({ userId: 1, updatedAt: -1 });
SupportConversationSchema.index({ status: 1, priority: 1, updatedAt: -1 });

export const SupportConversation =
  (mongoose.models.SupportConversation as mongoose.Model<SupportConversationDocument>) ||
  mongoose.model<SupportConversationDocument>('SupportConversation', SupportConversationSchema);
