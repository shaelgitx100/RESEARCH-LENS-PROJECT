import { asyncHandler } from '../Utils/asyncHandler.js';
import { createResearchGap, listResearchGaps } from '../Services/researchGapService.js';
import { z } from 'zod';

const saveGapSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(5000),
  category: z.string().trim().max(100).optional(),
  strength: z.string().trim().max(50).optional(),
  projectId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  supportingPaperIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(20).optional(),
  analysisResult: z.object({
    title: z.string().max(300), summary: z.string().max(5000),
    sections: z.array(z.object({ heading: z.string().max(300), content: z.string().max(5000) })).max(20),
    recommendations: z.array(z.string().max(2000)).max(20),
    evidence: z.array(z.object({ claim: z.string().max(1000), quote: z.string().max(1200), sourceLocation: z.string().max(300) })).max(30),
    confidence: z.string().max(50), limitations: z.array(z.string().max(2000)).max(20),
  }).optional(),
});

export const list = asyncHandler(async (req, res) => res.json({ items: await listResearchGaps(req.userId!, req.workspaceId!, typeof req.query.projectId === 'string' ? req.query.projectId : undefined) }));
export const create = asyncHandler(async (req, res) => {
  const parsed = saveGapSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'The research gap result is invalid or too large to save.' });
  return res.status(201).json(await createResearchGap(req.userId!, req.workspaceId!, parsed.data));
});
