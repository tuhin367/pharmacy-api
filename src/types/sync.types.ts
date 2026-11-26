import { z } from 'zod';

export const SyncItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  notes: z.string().nullable().optional(),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable().optional(),
});

export type SyncItem = z.infer<typeof SyncItemSchema>;

export const PullQuerySchema = z.object({
  since: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().positive().max(1000).default(500),
});

export type PullQuery = z.infer<typeof PullQuerySchema>;
