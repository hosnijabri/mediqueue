import express from 'express';
import { requireRole } from '../middleware/auth.js';
import * as c from '../controllers/clinicalController.js';
import { updateQueueTicketStatus, getNotifications } from '../controllers/adminController.js';

const router = express.Router();
const staff = requireRole('ADMIN', 'DOCTOR');
const doctor = requireRole('DOCTOR'); // consultation notes: no ADMIN route exists on purpose

router.patch('/tickets/:id/priority', staff, c.setTicketPriority);
router.get('/tickets/:id/priority-history', staff, c.getPriorityHistory);
router.get('/feedback', staff, c.listFeedback);

router.get('/doctor/queue', doctor, c.getMyQueue);
router.get('/doctor/notifications', doctor, getNotifications); // the dashboard bell, limited to this doctor
// Same status handler the admin uses (push, sockets, consultation records), limited to the doctor's own tickets
router.patch('/doctor/tickets/:id/status', doctor, c.ownTicketOnly, updateQueueTicketStatus);
router.get('/doctor/colleagues', doctor, c.listColleagues);
router.get('/doctor/patients/:patientId/notes', doctor, c.listPatientNotes);
router.get('/doctor/patients/:patientId/grants', doctor, c.listGrants);
router.post('/doctor/patients/:patientId/grants', doctor, c.createGrant);
router.get('/doctor/patients/:patientId/audit', doctor, c.patientNoteAudit);
router.delete('/doctor/grants/:id', doctor, c.revokeGrant);
router.post('/doctor/consultations/:consultationId/notes', doctor, c.createNote);
router.patch('/doctor/notes/:id', doctor, c.updateNote);
router.delete('/doctor/notes/:id', doctor, c.deleteNote);

// Medication list (shared by the clinic's doctors) and prescriptions written during a consultation
router.get('/doctor/medications', doctor, c.listMedications);
router.post('/doctor/medications', doctor, c.createMedication);
router.delete('/doctor/medications/:id', doctor, c.removeMedication);
router.get('/doctor/patients/:patientId/prescriptions', doctor, c.listPatientPrescriptions);
router.post('/doctor/consultations/:consultationId/prescriptions', doctor, c.createPrescription);
router.delete('/doctor/prescriptions/:id', doctor, c.deletePrescriptionItem);
router.get('/doctor/patients/:patientId/allergies', doctor, c.getAllergies);
router.put('/doctor/patients/:patientId/allergies', doctor, c.setAllergies);

// The signed-in patient's own prescriptions
router.get('/my/prescriptions', requireRole('PATIENT'), c.myPrescriptions);

export default router;
