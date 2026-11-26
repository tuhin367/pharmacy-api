import { Request, Response } from 'express';
import { z } from 'zod';
import { medicineSearchService } from '../services/medicineSearch.service';

const SearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query "q" must be at least 1 character long'),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export class MedicineController {
  /**
   * GET /api/medicines/search?q={query}&limit={limit}
   * Universal Prefix Tree (Trie) search across all medicine attributes
   */
  public searchMedicines(req: Request, res: Response): void {
    const parseResult = SearchQuerySchema.safeParse(req.query);
    if (!parseResult.success) {
      res.status(400).json({
        error: 'Invalid search query',
        details: parseResult.error.flatten(),
      });
      return;
    }

    const { q, limit } = parseResult.data;
    const response = medicineSearchService.search(q, limit);

    res.json(response);
  }

  /**
   * POST /api/medicines/search/reload
   * Reloads medicines directly from the MySQL database into the in-memory Trie
   */
  public async reloadSearchIndex(req: Request, res: Response): Promise<void> {
    try {
      const stats = await medicineSearchService.reload();
      res.json({
        success: true,
        message: 'Trie index reloaded successfully directly from database.',
        stats,
      });
    } catch (err) {
      console.error('[MedicineController] Reload error:', err);
      res.status(500).json({
        error: 'Failed to reload search index from database',
        details: (err as Error).message,
      });
    }
  }
}

export const medicineController = new MedicineController();
