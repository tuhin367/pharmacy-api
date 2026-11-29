import { Router } from 'express';
import { staffController } from '../controllers/staff.controller';
import { optionalAuthenticateToken } from '../middlewares/auth.middleware';

const router = Router();

// Attach JWT user context when Bearer token is present
router.use(optionalAuthenticateToken);

// List all staff of a specific pharmacy (with date attendance status & monthly %)
router.get('/', staffController.listStaff.bind(staffController));

// Unified attendance endpoint (status: 'Attend' | 'Absent')
router.post('/attendance', staffController.markAttendance.bind(staffController));

// Single staff details & attendance history
router.get('/:workerId', staffController.getStaffDetails.bind(staffController));

// Dedicated one-click Attend and Absent button endpoints
router.post('/:workerId/attend', (req, res) =>
  staffController.markAttendanceByButton(req, res, 'Attend')
);
router.post('/:workerId/absent', (req, res) =>
  staffController.markAttendanceByButton(req, res, 'Absent')
);

export default router;
