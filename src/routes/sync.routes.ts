import { Router } from 'express';
import { syncController } from '../controllers/sync.controller';

const router = Router();

// PUSH offline changes from mobile SQLite
router.post('/push', syncController.handlePush.bind(syncController));

// PULL delta changes since timestamp
router.get('/pull', syncController.handlePull.bind(syncController));

export default router;
