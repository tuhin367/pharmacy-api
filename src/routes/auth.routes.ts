import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Unified registration (account_type: 'pharmacy_owner' | 'user')
router.post('/register', authController.register.bind(authController));

// Dedicated registration endpoints for convenience
router.post('/register/owner', authController.registerOwner.bind(authController));
router.post('/register/user', authController.registerUser.bind(authController));

// Account sign in (mobile phone or email + password)
router.post('/login', authController.login.bind(authController));

// Current authenticated user profile
router.get('/me', authenticateToken, authController.getMe.bind(authController));

export default router;
