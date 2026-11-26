import { Router } from 'express';
import { systemController } from '../controllers/system.controller';

const router = Router();

// Health check endpoint
router.get('/health', systemController.getHealth.bind(systemController));

// Database tables inspection
router.get('/tables', systemController.getTables.bind(systemController));

export default router;
