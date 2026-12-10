import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { isDatabaseConnected } from '../Config/db.js';
import Review from '../Models/Review.js';
import { User } from '../model/index.js';
import { AppError } from '../Utils/AppError.js';

type ReviewRequest = Request & { userId?: string };
const router = Router();
const requireDatabase = (_req: Request, res: Response, next: NextFunction) =>
  isDatabaseConnected() ? next() : res.status(503).json({ error: 'MongoDB is not configured or unavailable.' });
const wrap = (fn: (req: ReviewRequest, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req as ReviewRequest, res)).catch(next);

const optionalAuthenticate = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header) return next();
  try {
    const key = process.env.JWT_SECRET;
    if (!key || key.length < 32) throw new Error('Authentication is unavailable.');
    const payload = jwt.verify(header.replace(/^Bearer\s+/i, ''), key) as { sub: string };
    (req as ReviewRequest).userId = payload.sub;
    return next();
  } catch {
    return res.status(401).json({ error: 'Your sign-in session is invalid. Please sign in again.' });
  }
};

const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as ReviewRequest).userId;
    const user = userId ? await User.findById(userId).select('role').lean() as any : null;
    if (user?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
    next();
  } catch (error) { next(error); }
};

const submissionLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Review submission limit reached. Please try again later.' },
});

const submissionSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  rating: z.number().int().min(1).max(6),
  reviewText: z.string().trim().min(1).max(1000),
}).strict();

const guestKeyFor = (req: Request, displayName: string) => createHmac('sha256', process.env.REVIEW_HASH_SECRET || process.env.JWT_SECRET || 'researchlens-review-key')
  .update(`${new Date().toISOString().slice(0, 7)}:${String(req.ip || req.socket.remoteAddress || 'unknown')}:${displayName.normalize('NFKC').toLocaleLowerCase()}`)
  .digest('hex');

router.get('/reviews/stats', requireDatabase, wrap(async (_req, res) => {
  const grouped = await Review.aggregate([
    { $match: { isApproved: true } },
    { $group: { _id: '$rating', count: { $sum: 1 }, totalRating: { $sum: '$rating' } } },
  ]);
  const counts = new Map<number, number>(grouped.map((item: any) => [Number(item._id), Number(item.count)]));
  const totalReviews = grouped.reduce((sum: number, item: any) => sum + Number(item.count), 0);
  const ratingSum = grouped.reduce((sum: number, item: any) => sum + Number(item.totalRating), 0);
  const distribution = Array.from({ length: 6 }, (_, index) => {
    const rating = index + 1;
    const count = counts.get(rating) || 0;
    return { rating, count, percentage: totalReviews ? Math.round((count / totalReviews) * 100) : 0 };
  });
  return res.json({ averageRating: totalReviews ? Math.round((ratingSum / totalReviews) * 10) / 10 : 0, totalReviews, distribution });
}));

router.get('/reviews', requireDatabase, wrap(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const reviews = await Review.find({ isApproved: true }).select('displayName rating reviewText createdAt')
    .sort({ createdAt: -1 }).limit(limit).lean();
  return res.json({ reviews });
}));

router.post('/reviews', requireDatabase, optionalAuthenticate, submissionLimiter, wrap(async (req, res) => {
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a rating and review.' });
  const reviewText = parsed.data.reviewText.replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!reviewText) return res.status(400).json({ error: 'Write a short review before submitting.' });

  let displayName = parsed.data.displayName?.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (req.userId) {
    const user = await User.findById(req.userId).select('name').lean() as any;
    if (!user) return res.status(401).json({ error: 'Your account could not be verified. Please sign in again.' });
    displayName = user.name;
  }
  if (!displayName || displayName.length < 2) return res.status(400).json({ error: 'Enter a display name for your review.' });

  const guestKeyHash = req.userId ? undefined : guestKeyFor(req, displayName);
  const identityFilter = req.userId ? { userId: req.userId } : { guestKeyHash };
  if (await Review.exists(identityFilter)) throw new AppError(409, 'A review has already been submitted from this account or network.');

  try {
    await Review.create({
      ...(req.userId ? { userId: req.userId } : { guestKeyHash }),
      displayName,
      rating: parsed.data.rating,
      reviewText: reviewText.slice(0, 1000),
      isApproved: false,
    });
  } catch (error: any) {
    if (error?.code === 11000) throw new AppError(409, 'A review has already been submitted from this account or network.');
    throw error;
  }
  return res.status(201).json({ message: 'Thank you. Your review is awaiting moderation before it appears publicly.' });
}));

router.get('/admin/reviews', requireDatabase, optionalAuthenticate, requireAdmin, wrap(async (req, res) => {
  const status = ['pending', 'approved', 'all'].includes(String(req.query.status)) ? String(req.query.status) : 'pending';
  const filter = status === 'all' ? {} : { isApproved: status === 'approved' };
  const reviews = await Review.find(filter).select('displayName rating reviewText isApproved createdAt')
    .sort({ createdAt: -1 }).limit(100).lean();
  return res.json({ reviews });
}));

router.patch('/admin/reviews/:id/approval', requireDatabase, optionalAuthenticate, requireAdmin, wrap(async (req, res) => {
  const parsed = z.object({ isApproved: z.boolean() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose whether to approve this review.' });
  const updated = await Review.findByIdAndUpdate(req.params.id, { $set: { isApproved: parsed.data.isApproved } }, { new: true })
    .select('displayName rating reviewText isApproved createdAt').lean();
  if (!updated) return res.status(404).json({ error: 'Review not found.' });
  return res.json({ review: updated });
}));

router.delete('/admin/reviews/:id', requireDatabase, optionalAuthenticate, requireAdmin, wrap(async (req, res) => {
  const deleted = await Review.findByIdAndDelete(req.params.id).select('_id').lean();
  if (!deleted) return res.status(404).json({ error: 'Review not found.' });
  return res.json({ ok: true });
}));

export default router;
