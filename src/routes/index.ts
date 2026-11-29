import { Router } from 'express';
import authRoutes from './auth.routes';
import medicineRoutes from './medicine.routes';
import inventoryRoutes from './inventory.routes';
import supplierRoutes from './supplier.routes';
import billRoutes from './bill.routes';
import shelfRoutes from './shelf.routes';
import staffRoutes from './staff.routes';
import reportRoutes from './report.routes';
import pharmacyRoutes from './pharmacy.routes';
import syncRoutes from './sync.routes';
import systemRoutes from './system.routes';
import { medicineController } from '../controllers/medicine.controller';

const apiRouter = Router();

// Authentication & Registration (Pharmacy Owner / Staff / Customer)
apiRouter.use('/auth', authRoutes);

// Dedicated medicine search & management
apiRouter.use('/medicines', medicineRoutes);

// Medicine inventory & batch stock management
apiRouter.use('/inventory', inventoryRoutes);

// Supplier list & creation
apiRouter.use('/suppliers', supplierRoutes);

// Billing & POS invoice generation
apiRouter.use('/bills', billRoutes);

// Shelf locations & medicines organized by shelf
apiRouter.use('/shelves', shelfRoutes);

// Pharmacy staff list & daily attendance
apiRouter.use('/staff', staffRoutes);

// Analytics & Reports (Sales, Expiring, Stock, Demanding Medicines)
apiRouter.use('/reports', reportRoutes);

// Pharmacy directory, shop name search, and nearby pharmacy discovery
apiRouter.use('/pharmacies', pharmacyRoutes);

// Direct universal search alias: GET /api/search?q=...
apiRouter.get('/search', medicineController.searchMedicines.bind(medicineController));

// Mobile offline sync endpoints: /api/sync/push, /api/sync/pull
apiRouter.use('/sync', syncRoutes);

// System health & tables: /api/health, /api/tables
apiRouter.use('/', systemRoutes);

export default apiRouter;
