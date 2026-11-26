import { Router } from 'express';
import { medicineController } from '../controllers/medicine.controller';

const router = Router();

// Universal Prefix Tree search for medicines
router.get('/search', medicineController.searchMedicines.bind(medicineController));

// Reload search index from database
router.post('/search/reload', medicineController.reloadSearchIndex.bind(medicineController));

export default router;
