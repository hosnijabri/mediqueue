/**
 * Admin Routes
 * All routes require ADMIN role (enforced in server.js via middleware).
 */

import { Router } from 'express';
import { getAgenda, updateAgendaReservation } from '../controllers/agendaController.js';
import {
  getDashboard,
  getNotifications,
  getStatistics,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getDoctors,
  createDoctor,
  updateDoctor,
  getPatients,
  getPatientDetails,
  createPatient,
  updatePatient,
  deletePatient,
  getStaff,
  createStaff,
  toggleStaffActive,
  getActivityLogs,
  getQueueMonitor,
  updateQueueTicketStatus,
  createWalkInTicket,
} from '../controllers/adminController.js';

const router = Router();

// Dashboard & Queue
router.get('/dashboard', getDashboard);
router.get('/statistics', getStatistics);
router.get('/notifications', getNotifications);
router.get('/queue', getQueueMonitor);
router.patch('/queue/tickets/:id/status', updateQueueTicketStatus);
router.post('/queue/walkin', createWalkInTicket);

// Daily agenda + check-in
router.get('/agenda', getAgenda);
router.patch('/agenda/reservations/:id', updateAgendaReservation);

// Departments
router.get('/departments', getDepartments);
router.post('/departments', createDepartment);
router.put('/departments/:id', updateDepartment);
router.delete('/departments/:id', deleteDepartment);

// Doctors
router.get('/doctors', getDoctors);
router.post('/doctors', createDoctor);
router.put('/doctors/:id', updateDoctor);

// Patients
router.get('/patients', getPatients);
router.get('/patients/:id', getPatientDetails);
router.post('/patients', createPatient);
router.put('/patients/:id', updatePatient);
router.delete('/patients/:id', deletePatient);

// Staff
router.get('/staff', getStaff);
router.post('/staff', createStaff);
router.patch('/staff/:id/toggle', toggleStaffActive);

// Logs
router.get('/activity-logs', getActivityLogs);

export default router;
