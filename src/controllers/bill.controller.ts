import { Response } from 'express';
import { z } from 'zod';
import {
  BillListQuerySchema,
  BillPharmacyScopeSchema,
  GenerateBillSchema,
} from '../types/bill.types';
import { billService } from '../services/bill.service';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from '../utils/HttpError';
import { resolvePharmacyScope } from '../utils/pharmacyScope';

const BillIdParamSchema = z.coerce.number().int().positive('billId must be a positive integer');

export class BillController {
  /**
   * GET /api/bills
   * Lists bills for the requesting pharmacy
   */
  public async listBills(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = BillListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid bill query parameters',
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
      const result = await billService.listBills(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[BillController] Failed to list bills:', err);
      res.status(500).json({
        error: 'Failed to retrieve bills',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/bills/:billId
   * Fetches full bill invoice and line items
   */
  public async getBillById(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = BillIdParamSchema.safeParse(req.params.billId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid billId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const scopeParse = BillPharmacyScopeSchema.safeParse(req.query);
    if (!scopeParse.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        details: scopeParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        scopeParse.data.pharmacy_id,
        scopeParse.data.store_id
      );
      const result = await billService.getBillById(paramParse.data, pharmacyId);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[BillController] Failed to retrieve bill:', err);
      res.status(500).json({
        error: 'Failed to retrieve bill details',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/bills (and POST /api/bills/generate)
   * Generates a bill, records Sale_Item rows, and deducts Stock transactionally
   */
  public async generateBill(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = GenerateBillSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid bill payload',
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
      const result = await billService.generateBill(
        pharmacyId,
        parsed.data,
        req.user?.worker_id,
        req.user?.user_id
      );
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[BillController] Failed to generate bill:', err);
      res.status(500).json({
        error: 'Failed to generate bill',
        details: (err as Error).message,
      });
    }
  }

  /**
   * PATCH /api/bills/:billId/cancel
   * Cancels a bill and restores stock quantities
   */
  public async cancelBill(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = BillIdParamSchema.safeParse(req.params.billId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid billId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const scopeParse = BillPharmacyScopeSchema.safeParse({
      pharmacy_id: req.body?.pharmacy_id ?? req.query.pharmacy_id,
      store_id: req.body?.store_id ?? req.query.store_id,
    });
    if (!scopeParse.success) {
      res.status(400).json({
        error: 'Invalid pharmacy scope parameters',
        details: scopeParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        scopeParse.data.pharmacy_id,
        scopeParse.data.store_id
      );
      const result = await billService.cancelBill(
        paramParse.data,
        pharmacyId,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[BillController] Failed to cancel bill:', err);
      res.status(500).json({
        error: 'Failed to cancel bill',
        details: (err as Error).message,
      });
    }
  }
}

export const billController = new BillController();
