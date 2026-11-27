import { Router } from 'express';
import medicineRoutes from './medicine.routes';
import inventoryRoutes from './inventory.routes';
import syncRoutes from './sync.routes';
import systemRoutes from './system.routes';
import { medicineController } from '../controllers/medicine.controller';

const apiRouter = Router();

// Dedicated medicine search & management
apiRouter.use('/medicines', medicineRoutes);

// Medicine inventory & batch stock management
apiRouter.use('/inventory', inventoryRoutes);

// Direct universal search alias: GET /api/search?q=...
apiRouter.get('/search', medicineController.searchMedicines.bind(medicineController));

// Mobile offline sync endpoints: /api/sync/push, /api/sync/pull
apiRouter.use('/sync', syncRoutes);

// System health & tables: /api/health, /api/tables
apiRouter.use('/', systemRoutes);

export default apiRouter;
