import { Router } from 'express';
import { inventoryController } from '../controllers/inventory.controller';

const router = Router();

// List current medicine inventory across batches and stock
router.get('/', inventoryController.getInventory.bind(inventoryController));

// Add/update medicine inventory stock from purchase/restock screen
router.post('/update', inventoryController.updateInventory.bind(inventoryController));

// Adjust stock quantity or pricing/expiry for a specific batch
router.patch('/:batchId', inventoryController.adjustBatchStock.bind(inventoryController));

export default router;
