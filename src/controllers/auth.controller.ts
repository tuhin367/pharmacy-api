import { Request, Response } from 'express';
import { z } from 'zod';
import {
  LoginSchema,
  RegisterOwnerSchema,
  RegisterUserSchema,
} from '../types/auth.types';
import { authService } from '../services/auth.service';
import { HttpError } from '../utils/HttpError';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';

const AccountTypeSchema = z.object({
  account_type: z.enum(['pharmacy_owner', 'user']),
});

export class AuthController {
  /**
   * POST /api/auth/register
   * Unified registration endpoint supporting 'pharmacy_owner' and 'user' (Staff / Customer)
   */
  public async register(req: Request, res: Response): Promise<void> {
    const typeParse = AccountTypeSchema.safeParse(req.body);
    if (!typeParse.success) {
      res.status(400).json({
        error: "account_type must be either 'pharmacy_owner' or 'user'",
        details: typeParse.error.flatten(),
      });
      return;
    }

    if (typeParse.data.account_type === 'pharmacy_owner') {
      await this.registerOwner(req, res);
      return;
    }

    await this.registerUser(req, res);
  }

  /**
   * POST /api/auth/register/owner
   * Registers a Pharmacy & Owner account
   */
  public async registerOwner(req: Request, res: Response): Promise<void> {
    const parsed = RegisterOwnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid pharmacy owner registration payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await authService.registerPharmacyOwner(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[AuthController] Owner registration failed:', err);
      res.status(500).json({
        error: 'Failed to register pharmacy owner account',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/auth/register/user
   * Registers a Staff (with store_id) or Customer account
   */
  public async registerUser(req: Request, res: Response): Promise<void> {
    const parsed = RegisterUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid user registration payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await authService.registerUser(parsed.data);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[AuthController] User registration failed:', err);
      res.status(500).json({
        error: 'Failed to register user account',
        details: (err as Error).message,
      });
    }
  }

  /**
   * POST /api/auth/login
   * Authenticates using mobile phone or email and password
   */
  public async login(req: Request, res: Response): Promise<void> {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid login credentials format',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const result = await authService.login(parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[AuthController] Login failed:', err);
      res.status(500).json({
        error: 'Failed to sign in',
        details: (err as Error).message,
      });
    }
  }

  /**
   * GET /api/auth/me
   * Returns current authenticated user profile from JWT token
   */
  public async getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    try {
      const result = await authService.getProfile(req.user.user_id);
      res.json(result);
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('[AuthController] Failed to fetch profile:', err);
      res.status(500).json({
        error: 'Failed to fetch user profile',
        details: (err as Error).message,
      });
    }
  }
}

export const authController = new AuthController();
