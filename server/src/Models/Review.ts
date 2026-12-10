import mongoose, { Schema, type Model } from 'mongoose';

const reviewSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  guestKeyHash: { type: String, select: false },
  displayName: { type: String, required: true, trim: true, maxlength: 80 },
  rating: { type: Number, required: true, min: 1, max: 6, validate: Number.isInteger },
  reviewText: { type: String, required: true, trim: true, maxlength: 1000 },
  isApproved: { type: Boolean, default: false, index: true },
}, { timestamps: true });

reviewSchema.index({ isApproved: 1, createdAt: -1 });
reviewSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } });
reviewSchema.index({ guestKeyHash: 1 }, { unique: true, partialFilterExpression: { guestKeyHash: { $type: 'string' } } });

const Review: Model<any> = mongoose.models.Review || mongoose.model('Review', reviewSchema);
export default Review;
