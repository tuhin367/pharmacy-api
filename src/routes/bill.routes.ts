import { Router } from 'express';
import { billController } from '../controllers/bill.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach JWT user context when Bearer token is present (for automatic pharmacy_id & worker_id scoping)
router.use(optionalAuthenticateToken);

// List bills for a pharmacy
router.get('/', billController.listBills.bind(billController));

// Get full bill / invoice details
router.get('/:billId', billController.getBillById.bind(billController));

// Generate a new bill & deduct stock
router.post('/', billController.generateBill.bind(billController));
router.post('/generate', billController.generateBill.bind(billController));

// Cancel a bill & restore stock
router.patch('/:billId/cancel', billController.cancelBill.bind(billController));

export default router;
