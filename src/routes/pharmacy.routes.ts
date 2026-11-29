import { Router } from 'express';
import { pharmacyController } from '../controllers/pharmacy.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach optional JWT user context so signed-in customers can match via saved default_address
router.use(optionalAuthenticateToken);

// Search pharmacy / shop names: GET /api/pharmacies/search?q=Central
router.get('/search', pharmacyController.searchPharmacies.bind(pharmacyController));

// Nearby pharmacies by GPS coordinates or location match: GET /api/pharmacies/nearby
router.get('/nearby', pharmacyController.getNearbyPharmacies.bind(pharmacyController));

// List pharmacies with optional filter: GET /api/pharmacies
router.get('/', pharmacyController.listPharmacies.bind(pharmacyController));

// Single pharmacy shop details: GET /api/pharmacies/:pharmacyId
router.get('/:pharmacyId', pharmacyController.getPharmacyById.bind(pharmacyController));

export default router;
