import { Request, Response } from 'express';
import { z } from 'zod';
import { SyncItemSchema, PullQuerySchema } from '../types/sync.types';
import { syncService } from '../services/sync.service';

const PushBodySchema = z.object({
  changes: z.array(SyncItemSchema),
});

export class SyncController {
  /**
   * POST /api/sync/push
   * Receives offline changes from mobile clients and upserts into MySQL
   */
  public async handlePush(req: Request, res: Response): Promise<void> {
    const parsed = PushBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const syncedCount = await syncService.processPush(parsed.data.changes);
      res.json({ success: true, syncedCount });
    } catch (err) {
      console.error('[SyncController] Push failed:', err);
      res.status(500).json({
        error: 'Database sync push failed',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/sync/pull?since={timestamp}&limit={number}
   * Returns records changed since client timestamp
   */
  public async handlePull(req: Request, res: Response): Promise<void> {
    const queryParse = PullQuerySchema.safeParse(req.query);
    if (!queryParse.success) {
      res.status(400).json({ error: queryParse.error.flatten() });
      return;
    }

    const { since, limit } = queryParse.data;

    try {
      const result = await syncService.processPull(since, limit);
      res.json(result);
    } catch (err) {
      console.error('[SyncController] Pull failed:', err);
      res.status(500).json({
        error: 'Failed to fetch delta changes',
        details: (err as Error).message,
      });
    }
  }
}

export const syncController = new SyncController();
