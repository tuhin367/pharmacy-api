import { Response } from 'express';
import { z } from 'zod';
import {
  ButtonAttendanceBodySchema,
  MarkAttendanceBodySchema,
  StaffDetailsQuerySchema,
  StaffListQuerySchema,
} from '../types/staff.types';
import { AttendanceStatus, staffService } from '../services/staff.service';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from '../utils/HttpError';
import { resolvePharmacyScope } from '../utils/pharmacyScope';

const WorkerIdParamSchema = z.coerce.number().int().positive('workerId must be a positive integer');

export class StaffController {
  /**
   * GET /api/staff
   * Lists all staff for a specific pharmacy with selected-date attendance status & monthly %
   */
  public async listStaff(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = StaffListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid staff query parameters',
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
      const result = await staffService.listStaff(pharmacyId, parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[StaffController] Failed to list staff:', err);
      res.status(500).json({
        error: 'Failed to retrieve staff list',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/staff/:workerId
   * Fetches full details and monthly attendance history for a staff member
   */
  public async getStaffDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    const paramParse = WorkerIdParamSchema.safeParse(req.params.workerId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid workerId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const queryParse = StaffDetailsQuerySchema.safeParse(req.query);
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
      const result = await staffService.getStaffDetails(
        paramParse.data,
        pharmacyId,
        queryParse.data.month
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[StaffController] Failed to retrieve staff details:', err);
      res.status(500).json({
        error: 'Failed to retrieve staff details',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/staff/attendance
   * Marks attendance ('Attend' or 'Absent') for a staff member
   */
  public async markAttendance(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = MarkAttendanceBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid attendance payload',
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
      const result = await staffService.markAttendance(
        pharmacyId,
        parsed.data.worker_id,
        parsed.data.status,
        parsed.data.date ?? parsed.data.attendance_date,
        parsed.data.notes,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[StaffController] Failed to mark attendance:', err);
      res.status(500).json({
        error: 'Failed to mark staff attendance',
        details: (err as Error).message,
      });
    }
  }

  /**
   * Shared handler for dedicated Attend / Absent button endpoints:
   * POST /api/staff/:workerId/attend and POST /api/staff/:workerId/absent
   */
  public async markAttendanceByButton(
    req: AuthenticatedRequest,
    res: Response,
    status: AttendanceStatus
  ): Promise<void> {
    const paramParse = WorkerIdParamSchema.safeParse(req.params.workerId);
    if (!paramParse.success) {
      res.status(400).json({
        error: 'Invalid workerId parameter',
        details: paramParse.error.flatten(),
      });
      return;
    }

    const bodyParse = ButtonAttendanceBodySchema.safeParse(req.body ?? {});
    if (!bodyParse.success) {
      res.status(400).json({
        error: 'Invalid attendance payload',
        details: bodyParse.error.flatten(),
      });
      return;
    }

    try {
      const pharmacyId = resolvePharmacyScope(
        req,
        bodyParse.data.pharmacy_id ??
          (req.query.pharmacy_id ? Number(req.query.pharmacy_id) : undefined),
        bodyParse.data.store_id ??
          (req.query.store_id ? Number(req.query.store_id) : undefined)
      );
      const result = await staffService.markAttendance(
        pharmacyId,
        paramParse.data,
        status,
        bodyParse.data.date ??
          bodyParse.data.attendance_date ??
          (typeof req.query.date === 'string' ? req.query.date : undefined),
        bodyParse.data.notes,
        req.user?.user_id
      );
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error(`[StaffController] Failed to mark ${status}:`, err);
      res.status(500).json({
        error: `Failed to mark staff as ${status}`,
        details: (err as Error).message,
      });
    }
  }
}

export const staffController = new StaffController();
