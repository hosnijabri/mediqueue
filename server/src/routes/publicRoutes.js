import { Router } from 'express';
import {
  getPublicDepartments,
  getPublicDoctors,
  getPublicDoctorById,
  createReservation,
  checkInByReference,
  getTicketStatus,
  submitTicketFeedback,
} from '../controllers/publicController.js';
import { getDoctorAvailability } from '../controllers/scheduleController.js';

const router = Router();

// Departments
router.get('/departments', getPublicDepartments);
router.get('/departments/:id/doctors', (req, res, next) => {
  req.query.dept = req.params.id;
  return getPublicDoctors(req, res, next);
});

// Doctors
router.get('/doctors', getPublicDoctors);
router.get('/doctors/:id', getPublicDoctorById);
router.get('/doctors/:id/availability', getDoctorAvailability);

// Reservations
router.post('/reservations', createReservation);

// Check-in (patient arrives at hospital with reference code)
router.post('/reservations/checkin', checkInByReference);

// Live queue ticket status (patient tracking page)
router.get('/queue/ticket/:ticketId', getTicketStatus);
router.post('/queue/ticket/:ticketId/feedback', submitTicketFeedback);

export default router;
