import { Response } from 'express';
import { z } from 'zod';
import {
  CreateSupplierSchema,
  PharmacyScopeQuerySchema,
  SupplierListQuerySchema,
  UpdateSupplierSchema,
} from '../types/supplier.types';
import { supplierService } from '../services/supplier.service';
import { HttpError } from '../utils/HttpError';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';

const SupplierIdParamSchema = z.coerce.number().int().positive('supplierId must be a positive integer');

function resolvePharmacyScope(
  req: AuthenticatedRequest,
  explicitPharmacyId?: number,
  explicitStoreId?: number
): number {
  const requestedId = explicitPharmacyId ?? explicitStoreId;
  const tokenPharmacyId = req.user?.pharmacy_id ?? undefined;

  if (req.user) {
    if (!tokenPharmacyId) {
      throw new HttpError(403, 'Only pharmacy owners or staff can manage pharmacy suppliers');
    }
    if (requestedId !== undefined && requestedId !== tokenPharmacyId) {
      throw new HttpError(
        403,
        `Forbidden: your account belongs to pharmacy_id=${tokenPharmacyId}, not pharmacy_id=${requestedId}`
      );
    }
    return tokenPharmacyId;
  }

  if (requestedId === undefined) {
    throw new HttpError(
      400,
      'pharmacy_id (or store_id) is required when not authenticated with a Pharmacy Bearer token'
    );
  }

  return requestedId;
}

export class SupplierController {
  /**
   * GET /api/suppliers
   * Lists suppliers belonging strictly to the requesting pharmacy
   */
  public async listSuppliers(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = SupplierListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid supplier query parameters',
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
      const result = await supplierService.listSuppliers(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[SupplierController] Failed to list suppliers:', err);
      res.status(500).json({
        error: 'Failed to retrieve suppliers',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/suppliers/:supplierId
   * Fetches full details for a single supplier belonging to the requesting pharmacy
   */
  public async getSupplierById(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = SupplierIdParamSchema.safeParse(req.params.supplierId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid supplierId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const queryParse = PharmacyScopeQuerySchema.safeParse(req.query);
    if (!queryParse.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: queryParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        queryParse.data.pharmacy_id,
        queryParse.data.store_id
      );
      const result = await supplierService.getSupplierById(paramParse.data, pharmacyId);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[SupplierController] Failed to fetch supplier:', err);
      res.status(500).json({
        error: 'Failed to retrieve supplier details',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/suppliers
   * Adds a new supplier for the requesting pharmacy
   */
  public async createSupplier(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = CreateSupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid supplier payload',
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
      const result = await supplierService.createSupplier(
        pharmacyId,
        parsed.data,
        req.user?.user_id
      );
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[SupplierController] Failed to create supplier:', err);
      res.status(500).json({
        error: 'Failed to create supplier',
        details: (err as Error).message,
      });
    }
  }

  /**
   * PATCH /api/suppliers/:supplierId
   * Updates supplier fields or verification status within the owning pharmacy
   */
  public async updateSupplier(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = SupplierIdParamSchema.safeParse(req.params.supplierId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid supplierId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const bodyParse = UpdateSupplierSchema.safeParse(req.body);
    if (!bodyParse.success) {
      res.status(400).json({
        error: 'Invalid supplier update payload',
        details: bodyParse.error.flatten(),
      });
      return;
    }

    const queryParse = PharmacyScopeQuerySchema.safeParse(req.query);
    if (!queryParse.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: queryParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        bodyParse.data.pharmacy_id ?? queryParse.data.pharmacy_id,
        bodyParse.data.store_id ?? queryParse.data.store_id
      );
      const result = await supplierService.updateSupplier(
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
      console.error('[SupplierController] Failed to update supplier:', err);
      res.status(500).json({
        error: 'Failed to update supplier',
        details: (err as Error).message,
      });
    }
  }
}

export const supplierController = new SupplierController();
