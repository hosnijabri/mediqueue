/**
 * Communication Routes
 * For doctor messaging, group chats, consultation requests.
 * Requires authentication AND DOCTOR/ADMIN role (enforced where this router is mounted, in server.js).
 */

import { Router } from 'express';
import {
  searchDoctors,
  getConversations,
  createOrGetPrivateConversation,
  createGroupConversation,
  getMessages,
  sendMessage,
  getConsultations,
  createConsultation,
  updateConsultationStatus,
  getNotifications,
  markNotificationRead,
} from '../controllers/communicationController.js';

const router = Router();

// Doctor search — not under /doctors/* on purpose: the public router already owns GET /doctors/:id,
// and since that's registered first, "/doctors/search" would always match :id="search" and never get here.
router.get('/doctor-search', searchDoctors);

// Conversations
router.get('/conversations', getConversations);
router.post('/conversations/private', createOrGetPrivateConversation);
router.post('/conversations/group', createGroupConversation);

// Messages within a conversation
router.get('/conversations/:id/messages', getMessages);
router.post('/conversations/:id/messages', sendMessage);

// Consultation requests
router.get('/consultations', getConsultations);
router.post('/consultations', createConsultation);
router.patch('/consultations/:id/status', updateConsultationStatus);

// Notifications
router.get('/notifications', getNotifications);
router.patch('/notifications/:id/read', markNotificationRead);

export default router;
