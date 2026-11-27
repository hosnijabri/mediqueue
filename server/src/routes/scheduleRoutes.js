/**
 * Schedule Routes — mounted at /api/schedules, requires DOCTOR or ADMIN (server.js).
 * Ownership (doctor edits only their own schedule) is enforced in the controller.
 */

import { Router } from 'express';
import { getSchedules, updateWeeklySchedule, upsertException, deleteException } from '../controllers/scheduleController.js';

const router = Router();

router.get('/', getSchedules);
router.put('/:doctorId', updateWeeklySchedule);
router.post('/:doctorId/exceptions', upsertException);
router.delete('/:doctorId/exceptions/:date', deleteException);

export default router;
