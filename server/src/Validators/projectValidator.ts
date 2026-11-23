import { z } from 'zod';

const projectObjectives = z.union([
  z.array(z.string().trim().min(1).max(400)).max(15),
  z.string().max(5000),
]).transform((value) => typeof value === 'string'
  ? value.split(/\r?\n/).map((objective) => objective.trim()).filter(Boolean).slice(0, 15)
  : value);

export const projectSchema = z.object({
  title: z.string().trim().min(1).max(200), topic: z.string().trim().max(300).default(''),
  description: z.string().trim().max(5000).optional(), objectives: projectObjectives.optional().default([]),
  keywords: z.array(z.string().trim().min(1).max(100)).max(30).optional().default([]), domain: z.string().trim().max(150).optional().default(''),
  status: z.enum(['planning', 'collecting', 'analyzing', 'reviewing', 'completed', 'archived', 'Active', 'Planning', 'Completed', 'Archived']).optional(),
});
