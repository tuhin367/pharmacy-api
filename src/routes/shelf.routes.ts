import { Router } from 'express';
import { shelfController } from '../controllers/shelf.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach JWT context if Bearer token is provided
router.use(optionalAuthenticateToken);

// List all medicines organized according to shelf (place /medicines BEFORE /:shelfId)
router.get('/medicines', shelfController.listMedicinesByShelf.bind(shelfController));
router.get('/', shelfController.listMedicinesByShelf.bind(shelfController));

// Save / Update shelf location and assign medicines (UI "Save" button)
router.post('/', shelfController.saveShelfLocation.bind(shelfController));
router.post('/update', shelfController.saveShelfLocation.bind(shelfController));
router.put('/update', shelfController.saveShelfLocation.bind(shelfController));

// Single shelf details, partial update, medicine assignment & removal
router.get('/:shelfId', shelfController.getShelfById.bind(shelfController));
router.patch('/:shelfId', shelfController.updateShelfById.bind(shelfController));
router.put('/:shelfId/assign', shelfController.assignMedicines.bind(shelfController));
router.post('/:shelfId/medicines', shelfController.assignMedicines.bind(shelfController));
router.delete('/:shelfId/medicines/:medId', shelfController.removeMedicine.bind(shelfController));

export default router;
