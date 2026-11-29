import { Response } from 'express';
import { z } from 'zod';
import {
  ListPharmaciesQuerySchema,
  NearbyPharmaciesQuerySchema,
  SearchPharmaciesQuerySchema,
} from '../types/pharmacy.types';
import { pharmacyService } from '../services/pharmacy.service';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from '../utils/HttpError';

const PharmacyIdParamSchema = z.coerce
  .number()
  .int()
  .positive('pharmacyId must be a positive integer');

export class PharmacyController {
  /**
   * GET /api/pharmacies
   * Lists pharmacies with optional shop name search filter.
   */
  public async listPharmacies(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = ListPharmaciesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid pharmacy list query parameters',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await pharmacyService.listPharmacies(parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[PharmacyController] Failed to list pharmacies:', err);
      res.status(500).json({
        error: 'Failed to retrieve pharmacies',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/pharmacies/search
   * Searches pharmacy / shop names (exact, prefix, and partial matches).
   */
  public async searchPharmacies(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = SearchPharmaciesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid shop search query parameters',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await pharmacyService.searchPharmacies(parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[PharmacyController] Shop search failed:', err);
      res.status(500).json({
        error: 'Failed to search pharmacies',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/pharmacies/nearby
   * Returns nearby pharmacies based on GPS coordinates (latitude/longitude)
   * or user text location/address match (query param or signed-in user's default_address).
   */
  public async getNearbyPharmacies(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = NearbyPharmaciesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid nearby pharmacy query parameters',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await pharmacyService.getNearbyPharmacies(parsed.data, req.user?.user_id);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[PharmacyController] Nearby pharmacy lookup failed:', err);
      res.status(500).json({
        error: 'Failed to find nearby pharmacies',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/pharmacies/:pharmacyId
   * Fetches full details for a single pharmacy shop.
   */
  public async getPharmacyById(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = PharmacyIdParamSchema.safeParse(req.params.pharmacyId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid pharmacyId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    try {
      const result = await pharmacyService.getPharmacyById(paramParse.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[PharmacyController] Failed to fetch pharmacy details:', err);
      res.status(500).json({
        error: 'Failed to retrieve pharmacy details',
        details: (err as Error).message,
      });
    }
  }
}

export const pharmacyController = new PharmacyController();
