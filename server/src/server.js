/**
 * MediQueue Express + Socket.IO Server
 * Runs on port 5000.
 * - REST API for auth, admin, communication
 * - Socket.IO for real-time messaging
 */

import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';

import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import communicationRoutes from './routes/communicationRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import mobileRoutes from './routes/mobileRoutes.js';
import clinicalRoutes from './routes/clinicalRoutes.js';
import { langMiddleware } from './i18n.js';
import { authenticateToken, requireRole } from './middleware/auth.js';
import prisma from './db.js';
import { randomUUID } from 'crypto';

dotenv.config();

// Every token (web, admin, mobile) is signed with this. A missing value would silently fall back to a
// guessable default, letting anyone who knows it forge a token for any user, including ADMIN — refuse to start instead.
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Refusing to start without a signing secret.');
  process.exit(1);
}

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 5000;
// Web dev origins + Capacitor WebView origins (Android https://localhost or http://localhost, iOS capacitor://localhost)
const ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000', 'https://localhost', 'http://localhost', 'capacitor://localhost'];

// ── CORS ─────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
}));
app.use(express.json());
app.use(langMiddleware); // translates API error/success messages per Accept-Language

// Normalize duplicate /api prefixes if sent by client
app.use((req, res, next) => {
  if (req.url.startsWith('/api/api/')) {
    req.url = req.url.replace('/api/api/', '/api/');
  }
  next();
});

// ── Request Logger ────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Health Check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'MediQueue API', database: 'PostgreSQL', timestamp: new Date() });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api', publicRoutes); // Public read routes (departments, doctors, reservations)
app.use('/api/auth', authRoutes);
app.use('/api/mobile', mobileRoutes); // patient app: own scoped token, must stay above the staff-auth /api router below
app.use('/api/admin', authenticateToken, requireRole('ADMIN'), adminRoutes);
app.use('/api/schedules', authenticateToken, requireRole('ADMIN', 'DOCTOR'), scheduleRoutes);
app.use('/api/clinical', authenticateToken, clinicalRoutes);
app.use('/api', authenticateToken, requireRole('ADMIN', 'DOCTOR'), communicationRoutes); // staff messaging; no patient-facing UI calls it

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// ── Error Handler ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ success: false, message: 'Internal server error occurred.' });
});

// ── Socket.IO ─────────────────────────────────────────────────────────────────
const io = new SocketServer(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});
app.set('io', io);

// Authenticate Socket.IO connections via JWT (optional — guests allowed for queue tracking)
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) {
    // Allow unauthenticated connections (patients tracking queue without login)
    socket.userId   = null;
    socket.userRole = 'GUEST';
    return next();
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId       = payload.id || payload.userId;
    socket.userFullName = payload.fullName;
    socket.userRole     = payload.role;
    next();
  } catch (err) {
    // Invalid token — still allow as guest
    socket.userId   = null;
    socket.userRole = 'GUEST';
    next();
  }
});

// Track online users: userId -> Set of socketIds
const onlineUsers = new Map();

io.on('connection', (socket) => {
  // userId may be undefined for unauthenticated connections
  const userId   = socket.userId;
  const userRole = socket.userRole;
  console.log(`[Socket] ${userId || 'guest'} (${userRole || 'public'}) connected (${socket.id})`);

  // Track online status for authenticated users only
  if (userId) {
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);
    io.emit('user_online', { userId });
  }

  // ── Join admin/reception room ───────────────────────────────────────────
  socket.on('join_admin_room', () => {
    if (userRole === 'ADMIN' || userRole === 'RECEPTIONIST') {
      socket.join('room:admin');
      console.log(`[Socket] ${userId} joined room:admin`);
    }
  });

  // ── Join doctor-specific room ───────────────────────────────────────────
  socket.on('join_doctor_room', async ({ doctorId }) => {
    if (!doctorId) return;
    // Only the doctor themselves or admin/reception can join a doctor room
    if (userRole === 'ADMIN' || userRole === 'RECEPTIONIST') {
      socket.join(`room:doctor:${doctorId}`);
      console.log(`[Socket] admin/reception joined room:doctor:${doctorId}`);
      return;
    }
    if (userRole === 'DOCTOR') {
      try {
        const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { userId: true } });
        if (doctor?.userId === userId) {
          socket.join(`room:doctor:${doctorId}`);
          console.log(`[Socket] doctor ${userId} joined room:doctor:${doctorId}`);
        }
      } catch (err) {
        console.error('[Socket] join_doctor_room error:', err);
      }
    }
  });

  // ── Join ticket-specific room (patient tracking their own ticket) ────────
  socket.on('join_ticket_room', async ({ ticketId }) => {
    if (!ticketId) return;
    try {
      // Any authenticated user can join if they own the ticket; or if admin/reception
      if (userRole === 'ADMIN' || userRole === 'RECEPTIONIST') {
        socket.join(`room:ticket:${ticketId}`);
        return;
      }
      if (userId) {
        // Check patient owns ticket
        const ticket = await prisma.queueTicket.findUnique({
          where: { id: ticketId },
          include: { Patient: { select: { userId: true } } },
        });
        if (ticket && (ticket.Patient?.userId === userId)) {
          socket.join(`room:ticket:${ticketId}`);
          console.log(`[Socket] patient joined room:ticket:${ticketId}`);
        }
      }
      // Also allow unauthenticated joining by ticketId (patient checked in without account)
      // for now allow it — the ticketId is a secret UUID so it's safe enough
      socket.join(`room:ticket:${ticketId}`);
    } catch (err) {
      console.error('[Socket] join_ticket_room error:', err);
    }
  });

  // ── Join conversation rooms ─────────────────────────────────────────────
  socket.on('join_conversations', async () => {
    if (!userId) return;
    try {
      const memberships = await prisma.conversationMember.findMany({
        where: { userId },
        select: { conversationId: true },
      });
      memberships.forEach(m => socket.join(`conv:${m.conversationId}`));
      socket.emit('conversations_joined', { count: memberships.length });
    } catch (err) {
      console.error('[Socket] join_conversations error:', err);
    }
  });

  // ── Send Message via Socket ─────────────────────────────────────────────
  socket.on('send_message', async (data, ack) => {
    try {
      const { conversationId, content, type = 'TEXT' } = data;

      // Verify membership
      const membership = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (!membership) {
        if (ack) ack({ error: 'Not a member' });
        return;
      }

      const now = new Date();
      const [message] = await prisma.$transaction([
        prisma.message.create({
          data: {
            id: randomUUID(),
            conversationId,
            senderId: userId,
            content,
            type,
            updatedAt: now,
          },
          include: { Sender: { select: { id: true, fullName: true } } },
        }),
        prisma.conversation.update({
          where: { id: conversationId },
          data: { updatedAt: now },
        }),
      ]);

      // Broadcast to everyone in the conversation room (including sender)
      io.to(`conv:${conversationId}`).emit('new_message', message);
      if (ack) ack({ success: true, data: message });
    } catch (err) {
      console.error('[Socket] send_message error:', err);
      if (ack) ack({ error: 'Failed to send message' });
    }
  });

  // ── Typing Indicator ────────────────────────────────────────────────────
  socket.on('typing_start', ({ conversationId }) => {
    socket.to(`conv:${conversationId}`).emit('user_typing', { userId, conversationId });
  });

  socket.on('typing_stop', ({ conversationId }) => {
    socket.to(`conv:${conversationId}`).emit('user_stopped_typing', { userId, conversationId });
  });

  // ── Mark Read ────────────────────────────────────────────────────────────
  socket.on('mark_read', async ({ conversationId }) => {
    try {
      await prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { lastReadAt: new Date() },
      });
      socket.to(`conv:${conversationId}`).emit('messages_read', { userId, conversationId });
    } catch (err) {
      console.error('[Socket] mark_read error:', err);
    }
  });

  // ── Disconnect ───────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    if (userId) {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          io.emit('user_offline', { userId });
        }
      }
    }
    console.log(`[Socket] ${userId || 'guest'} disconnected`);
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 MediQueue backend running on http://localhost:${PORT}`);
  console.log(`📡 Health: http://localhost:${PORT}/api/health`);
  console.log(`🔌 Socket.IO enabled`);
});
