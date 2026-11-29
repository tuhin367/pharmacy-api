import { Router } from 'express';
import { reportController } from '../controllers/report.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach JWT user context when Bearer token is present
router.use(optionalAuthenticateToken);

// 1. Monthly Sales Report
router.get('/sales', reportController.getSalesReport.bind(reportController));

// 2. Expire Products Report
router.get('/expiring', reportController.getExpireReport.bind(reportController));
router.get('/expired', reportController.getExpireReport.bind(reportController));

// 3. Stock Report
router.get('/stock', reportController.getStockReport.bind(reportController));

// 4. Demanding Medicine Report
router.get(
  '/demanding-medicines',
  reportController.getDemandingMedicineReport.bind(reportController)
);
router.get('/demanding', reportController.getDemandingMedicineReport.bind(reportController));

export default router;
