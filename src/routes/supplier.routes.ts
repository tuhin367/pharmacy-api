import { Router } from 'express';
import { supplierController } from '../controllers/supplier.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach JWT user context when Bearer token is present (for automatic pharmacy_id scoping)
router.use(optionalAuthenticateToken);

// List suppliers for a specific pharmacy
router.get('/', supplierController.listSuppliers.bind(supplierController));

// Get single supplier details
router.get('/:supplierId', supplierController.getSupplierById.bind(supplierController));

// Add new supplier for a specific pharmacy
router.post('/', supplierController.createSupplier.bind(supplierController));

// Update supplier details or verification status
router.patch('/:supplierId', supplierController.updateSupplier.bind(supplierController));

export default router;
