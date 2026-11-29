import { Response } from 'express';
import {
  DemandingReportQuerySchema,
  ExpireReportQuerySchema,
  SalesReportQuerySchema,
  StockReportQuerySchema,
} from '../types/report.types';
import { reportService } from '../services/report.service';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from '../utils/HttpError';
import { resolvePharmacyScope } from '../utils/pharmacyScope';

export class ReportController {
  /**
   * GET /api/reports/sales
   */
  public async getSalesReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = SalesReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid sales report query parameters',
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
      const result = await reportService.getSalesReport(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ReportController] Sales report failed:', err);
      res.status(500).json({
        error: 'Failed to generate sales report',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/reports/expiring
   */
  public async getExpireReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = ExpireReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid expire report query parameters',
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
      const result = await reportService.getExpireReport(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ReportController] Expire report failed:', err);
      res.status(500).json({
        error: 'Failed to generate expire products report',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/reports/stock
   */
  public async getStockReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = StockReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid stock report query parameters',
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
      const result = await reportService.getStockReport(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ReportController] Stock report failed:', err);
      res.status(500).json({
        error: 'Failed to generate stock report',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/reports/demanding-medicines
   */
  public async getDemandingMedicineReport(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    const parsed = DemandingReportQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid demanding medicine report query parameters',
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
      const result = await reportService.getDemandingMedicineReport(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[ReportController] Demanding medicine report failed:', err);
      res.status(500).json({
        error: 'Failed to generate demanding medicine report',
        details: (err as Error).message,
      });
    }
  }
}

export const reportController = new ReportController();
