import { Response } from 'express';
import { z } from 'zod';
import {
  AssignMedicinesToShelfSchema,
  SaveShelfLocationSchema,
  ShelfMedicinesQuerySchema,
  ShelfScopeSchema,
  UpdateShelfByIdSchema,
} from '../types/shelf.types';
import { shelfService } from '../services/shelf.service';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from '../utils/HttpError';
import { resolvePharmacyScope } from '../utils/pharmacyScope';

const ShelfIdParamSchema = z.coerce.number().int().positive('shelfId must be a positive integer');
const MedIdParamSchema = z.coerce.number().int().positive('medId must be a positive integer');

export class ShelfController {
  /**
   * GET /api/shelves (and GET /api/shelves/medicines)
   * Lists all medicines grouped or ordered by Shelf Location for a pharmacy
   */
  public async listMedicinesByShelf(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = ShelfMedicinesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid shelf query parameters',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        parsed.data.pharmacy_id,
        parsed.data.store_id
      );
      const result = await shelfService.listMedicinesByShelf(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to list medicines by shelf:', err);
      res.status(500).json({
        error: 'Failed to retrieve medicines by shelf',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/shelves/:shelfId
   * Fetches a single shelf location and its assigned medicines
   */
  public async getShelfById(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = ShelfIdParamSchema.safeParse(req.params.shelfId);
    if (!paramParse.success) {
      res.status(400).json({ error: 'Invalid shelfId parameter' });
      return;
    }

    const scopeParse = ShelfScopeSchema.safeParse(req.query);
    if (!scopeParse.success) {
      res.status(400).json({ error: 'Invalid query parameters' });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        scopeParse.data.pharmacy_id,
        scopeParse.data.store_id
      );
      const result = await shelfService.getShelfById(paramParse.data, pharmacyId);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to get shelf:', err);
      res.status(500).json({
        error: 'Failed to retrieve shelf details',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/shelves (and POST/PUT /api/shelves/update)
   * Creates or updates a shelf location and assigns medicines to it
   */
  public async saveShelfLocation(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = SaveShelfLocationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid shelf location payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        parsed.data.pharmacy_id,
        parsed.data.store_id
      );
      const result = await shelfService.saveOrUpdateShelfLocation(
        pharmacyId,
        parsed.data,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to save shelf location:', err);
      res.status(500).json({
        error: 'Failed to save shelf location',
        details: (err as Error).message,
      });
    }
  }

  /**
   * PATCH /api/shelves/:shelfId
   * Partially updates an existing shelf and optionally assigns medicines
   */
  public async updateShelfById(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = ShelfIdParamSchema.safeParse(req.params.shelfId);
    if (!paramParse.success) {
      res.status(400).json({ error: 'Invalid shelfId parameter' });
      return;
    }

    const bodyParse = UpdateShelfByIdSchema.safeParse(req.body);
    if (!bodyParse.success) {
      res.status(400).json({
        error: 'Invalid shelf update payload',
        details: bodyParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        bodyParse.data.pharmacy_id ?? (req.query.pharmacy_id ? Number(req.query.pharmacy_id) : undefined),
        bodyParse.data.store_id ?? (req.query.store_id ? Number(req.query.store_id) : undefined)
      );
      const result = await shelfService.updateShelfById(
        paramParse.data,
        pharmacyId,
        bodyParse.data,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to update shelf:', err);
      res.status(500).json({
        error: 'Failed to update shelf location',
        details: (err as Error).message,
      });
    }
  }

  /**
   * PUT /api/shelves/:shelfId/assign (and POST /api/shelves/:shelfId/medicines)
   * Assigns particular medicine(s) to a specific shelf
   */
  public async assignMedicines(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = ShelfIdParamSchema.safeParse(req.params.shelfId);
    if (!paramParse.success) {
      res.status(400).json({ error: 'Invalid shelfId parameter' });
      return;
    }

    const bodyParse = AssignMedicinesToShelfSchema.safeParse(req.body);
    if (!bodyParse.success) {
      res.status(400).json({
        error: 'Invalid medicine assignment payload',
        details: bodyParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        bodyParse.data.pharmacy_id ?? (req.query.pharmacy_id ? Number(req.query.pharmacy_id) : undefined),
        bodyParse.data.store_id ?? (req.query.store_id ? Number(req.query.store_id) : undefined)
      );
      const result = await shelfService.assignMedicinesToShelf(
        paramParse.data,
        pharmacyId,
        bodyParse.data,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to assign medicines:', err);
      res.status(500).json({
        error: 'Failed to assign medicines to shelf',
        details: (err as Error).message,
      });
    }
  }

  /**
   * DELETE /api/shelves/:shelfId/medicines/:medId
   * Unassigns a medicine from a shelf
   */
  public async removeMedicine(req: AuthenticatedRequest, res: Response): Promise<void> {
    const shelfParse = ShelfIdParamSchema.safeParse(req.params.shelfId);
    const medParse = MedIdParamSchema.safeParse(req.params.medId);
    if (!shelfParse.success || !medParse.success) {
      res.status(400).json({ error: 'Invalid shelfId or medId parameter' });
      return;
    }

    const scopeParse = ShelfScopeSchema.safeParse(req.query);
    if (!scopeParse.success) {
      res.status(400).json({ error: 'Invalid query parameters' });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        scopeParse.data.pharmacy_id,
        scopeParse.data.store_id
      );
      const result = await shelfService.removeMedicineFromShelf(
        shelfParse.data,
        medParse.data,
        pharmacyId,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ShelfController] Failed to remove medicine from shelf:', err);
      res.status(500).json({
        error: 'Failed to remove medicine from shelf',
        details: (err as Error).message,
      });
    }
  }
}

export const shelfController = new ShelfController();
