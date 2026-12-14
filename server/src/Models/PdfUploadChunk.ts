import mongoose, { Schema } from 'mongoose';

const pdfUploadChunkSchema = new Schema(
  {
    uploadId: { type: String, required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    chunkIndex: { type: Number, required: true },
    totalChunks: { type: Number, required: true },
    data: { type: Buffer, required: true },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 60 * 60 * 1000) },
  },
  { timestamps: true },
);

pdfUploadChunkSchema.index({ uploadId: 1, ownerId: 1, chunkIndex: 1 }, { unique: true });
pdfUploadChunkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PdfUploadChunk =
  mongoose.models.PdfUploadChunk || mongoose.model('PdfUploadChunk', pdfUploadChunkSchema);
