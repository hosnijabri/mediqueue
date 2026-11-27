/**
 * Mobile Routes — mounted at /api/mobile (patient app).
 * /link is public (guarded by code + phone + rate limit); everything else needs the mobile token.
 */

import { Router } from 'express';
import { linkBooking, requireMobile, getStatus, registerPushToken, removePushToken, submitFeedback, setLang, getPrescriptions } from '../controllers/mobileController.js';

const router = Router();

router.post('/link', linkBooking);
router.get('/status', requireMobile, getStatus);
router.post('/push-token', requireMobile, registerPushToken);
router.delete('/push-token', requireMobile, removePushToken);
router.post('/feedback', requireMobile, submitFeedback);
router.put('/lang', requireMobile, setLang);
router.get('/prescriptions', requireMobile, getPrescriptions);

export default router;
