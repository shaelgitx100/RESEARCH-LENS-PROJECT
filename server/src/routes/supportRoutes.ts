import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { isDatabaseConnected } from '../Config/db.js';
import { User } from '../model/index.js';
import {
  addAdminInternalNote,
  createUserSupportMessage,
  deleteAdminSupportMessage,
  deleteUserSupportMessage,
  getAdminSupportConversation,
  getAdminSupportStatistics,
  getUserSupportConversation,
  listAdminSupportMessages,
  listUserSupportMessages,
  markAdminSupportRead,
  markUserSupportRead,
  replyAdminSupportConversation,
  replyUserSupportConversation,
  updateAdminSupportPriority,
  updateAdminSupportStatus,
  type SupportAuthRequest,
} from '../Controllers/supportController.js';

const router = Router();

const requireDatabase = (_req: Request, res: Response, next: NextFunction) =>
  isDatabaseConnected() ? next() : res.status(503).json({ error: 'MongoDB is not configured or unavailable.' });

const authenticate = (req: Request, res: Response, next: NextFunction) => {
  try {
    const key = process.env.JWT_SECRET;
    if (!key || key.length < 32) throw new Error('JWT secret is not configured.');
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const payload = jwt.verify(token || '', key) as { sub: string };
    (req as SupportAuthRequest).userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: 'Authentication required.' });
  }
};

const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as SupportAuthRequest).userId;
    const user = userId ? ((await User.findById(userId).select('role').lean()) as any) : null;
    if (user?.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    next();
  } catch (err) {
    next(err);
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 3,
  },
});

const maybeUploadAttachments = (req: Request, res: Response, next: NextFunction) => {
  if (req.is('multipart/form-data')) {
    upload.array('attachments', 3)(req, res, (err: any) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Invalid attachment upload.' });
      }
      next();
    });
    return;
  }
  next();
};

const supportSubmissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many support messages submitted. Please wait a few minutes and try again.' },
});

const wrap =
  (fn: (req: SupportAuthRequest, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req as SupportAuthRequest, res)).catch(next);

// User Private Support Center endpoints
router.post(
  '/support/messages',
  requireDatabase,
  authenticate,
  supportSubmissionLimiter,
  maybeUploadAttachments,
  wrap(createUserSupportMessage),
);
router.get('/support/messages', requireDatabase, authenticate, wrap(listUserSupportMessages));
router.get('/support/messages/:id', requireDatabase, authenticate, wrap(getUserSupportConversation));
router.post(
  '/support/messages/:id/reply',
  requireDatabase,
  authenticate,
  supportSubmissionLimiter,
  maybeUploadAttachments,
  wrap(replyUserSupportConversation),
);
router.delete('/support/messages/:id/:messageId', requireDatabase, authenticate, wrap(deleteUserSupportMessage));
router.patch('/support/messages/:id/read', requireDatabase, authenticate, wrap(markUserSupportRead));

// Admin Messages & Support endpoints
router.get('/admin/support/statistics', requireDatabase, authenticate, requireAdmin, wrap(getAdminSupportStatistics));
router.get('/admin/support/messages', requireDatabase, authenticate, requireAdmin, wrap(listAdminSupportMessages));
router.get('/admin/support/messages/:id', requireDatabase, authenticate, requireAdmin, wrap(getAdminSupportConversation));
router.post('/admin/support/messages/:id/reply', requireDatabase, authenticate, requireAdmin, wrap(replyAdminSupportConversation));
router.delete('/admin/support/messages/:id/:messageId', requireDatabase, authenticate, requireAdmin, wrap(deleteAdminSupportMessage));
router.post('/admin/support/messages/:id/notes', requireDatabase, authenticate, requireAdmin, wrap(addAdminInternalNote));
router.patch('/admin/support/messages/:id/status', requireDatabase, authenticate, requireAdmin, wrap(updateAdminSupportStatus));
router.patch('/admin/support/messages/:id/priority', requireDatabase, authenticate, requireAdmin, wrap(updateAdminSupportPriority));
router.patch('/admin/support/messages/:id/read', requireDatabase, authenticate, requireAdmin, wrap(markAdminSupportRead));

export default router;
