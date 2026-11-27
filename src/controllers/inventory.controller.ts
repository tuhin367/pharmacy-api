import { Request, Response } from 'express';
import { z } from 'zod';
import {
  BatchStockAdjustSchema,
  InventoryListQuerySchema,
  InventoryUpdateSchema,
} from '../types/inventory.types';
import { HttpError, inventoryService } from '../services/inventory.service';

const BatchIdParamSchema = z.coerce.number().int().positive('batchId must be a positive integer');

export class InventoryController {
  /**
   * GET /api/inventory
   * Lists medicine inventory across batches and stock
   */
  public async getInventory(req: Request, res: Response): Promise<void> {
    const parsed = InventoryListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await inventoryService.getInventory(parsed.data);
      res.json(result);
    } catch (err) {
      console.error('[InventoryController] Failed to fetch inventory:', err);
      res.status(500).json({
        error: 'Failed to retrieve inventory',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/inventory/update
   * Adds or updates medicine batch stock and records the purchase transaction
   */
  public async updateInventory(req: Request, res: Response): Promise<void> {
    const parsed = InventoryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid inventory update payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await inventoryService.updateMedicineInventory(parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[InventoryController] Inventory update failed:', err);
      res.status(500).json({
        error: 'Failed to update medicine inventory',
        details: (err as Error).message,
      });
    }
  }

  /**
   * PATCH /api/inventory/:batchId
   * Adjusts stock quantity (add, deduct, or set) and optional batch details
   */
  public async adjustBatchStock(req: Request, res: Response): Promise<void> {
    const paramParse = BatchIdParamSchema.safeParse(req.params.batchId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid batchId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const bodyParse = BatchStockAdjustSchema.safeParse(req.body);
    if (!bodyParse.success) {
      res.status(400).json({
        error: 'Invalid stock adjustment payload',
        details: bodyParse.error.flatten(),
      });
      return;
    }

    try {
      const result = await inventoryService.adjustBatchStock(paramParse.data, bodyParse.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[InventoryController] Stock adjustment failed:', err);
      res.status(500).json({
        error: 'Failed to adjust batch stock',
        details: (err as Error).message,
      });
    }
  }
}

export const inventoryController = new InventoryController();
