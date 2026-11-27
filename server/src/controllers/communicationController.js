/**
 * Communication Controller
 * Handles doctor messaging, group chats, and consultation requests.
 * All messages are persisted in PostgreSQL.
 */

import prisma from '../db.js';
import { randomUUID } from 'crypto';

// ── Search Doctors ────────────────────────────────────────────────────────────
export async function searchDoctors(req, res) {
  try {
    const { q = '' } = req.query;
    const doctors = await prisma.doctor.findMany({
      where: {
        isActive: true,
        User: {
          isActive: true,
          fullName: { contains: q, mode: 'insensitive' },
          id: { not: req.user.id }, // exclude self
        },
      },
      include: {
        User: { select: { id: true, fullName: true, email: true } },
        Department: { select: { name: true } },
      },
      take: 20,
    });
    res.json({ success: true, data: doctors });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Search failed.' });
  }
}

// ── Get All Conversations for current user ────────────────────────────────────
export async function getConversations(req, res) {
  try {
    const userId = req.user.id;

    const memberships = await prisma.conversationMember.findMany({
      where: { userId },
      include: {
        Conversation: {
          include: {
            Members: {
              include: { User: { select: { id: true, fullName: true, email: true } } },
            },
            Messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    // Attach unread count
    const result = await Promise.all(memberships.map(async (m) => {
      const unread = await prisma.message.count({
        where: {
          conversationId: m.conversationId,
          createdAt: { gt: m.lastReadAt || new Date(0) },
          senderId: { not: userId },
        },
      });
      return {
        ...m.Conversation,
        unreadCount: unread,
        myMembership: { role: m.role, lastReadAt: m.lastReadAt },
      };
    }));

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('getConversations error:', err);
    res.status(500).json({ success: false, message: 'Failed to load conversations.' });
  }
}

// ── Create or Get Private Conversation ────────────────────────────────────────
export async function createOrGetPrivateConversation(req, res) {
  try {
    const { targetUserId } = req.body;
    const myUserId = req.user.id;

    if (!targetUserId) return res.status(400).json({ success: false, message: 'targetUserId is required.' });

    // Check if private conversation already exists between these two users
    const existingMembership = await prisma.conversationMember.findFirst({
      where: {
        userId: myUserId,
        Conversation: {
          type: 'PRIVATE',
          Members: {
            some: { userId: targetUserId }
          }
        }
      },
      select: { conversationId: true }
    });

    if (existingMembership) {
      const conv = await prisma.conversation.findUnique({
        where: { id: existingMembership.conversationId },
        include: {
          Members: { include: { User: { select: { id: true, fullName: true, email: true } } } },
          Messages: { orderBy: { createdAt: 'desc' }, take: 20 },
        },
      });
      return res.json({ success: true, data: conv, existing: true });
    }

    // Create new private conversation
    const now = new Date();
    const convId = randomUUID();
    const conv = await prisma.conversation.create({
      data: {
        id: convId,
        type: 'PRIVATE',
        updatedAt: now,
        Members: {
          create: [
            { id: randomUUID(), userId: myUserId },
            { id: randomUUID(), userId: targetUserId },
          ],
        },
      },
      include: {
        Members: { include: { User: { select: { id: true, fullName: true, email: true } } } },
        Messages: true,
      },
    });

    res.status(201).json({ success: true, data: conv, existing: false });
  } catch (err) {
    console.error('createConversation error:', err);
    res.status(500).json({ success: false, message: 'Failed to create conversation.' });
  }
}

// ── Create Group Conversation ────────────────────────────────────────────────
export async function createGroupConversation(req, res) {
  try {
    const { name, memberIds = [], departmentId } = req.body;
    const myUserId = req.user.id;

    if (!name) return res.status(400).json({ success: false, message: 'Group name is required.' });

    const allMembers = [...new Set([myUserId, ...memberIds])];
    const now = new Date();

    const conv = await prisma.conversation.create({
      data: {
        id: randomUUID(),
        type: 'GROUP',
        name,
        departmentId: departmentId || null,
        updatedAt: now,
        Members: {
          create: allMembers.map((uid, i) => ({
            id: randomUUID(),
            userId: uid,
            role: i === 0 ? 'ADMIN' : 'MEMBER',
          })),
        },
      },
      include: {
        Members: { include: { User: { select: { id: true, fullName: true } } } },
      },
    });

    res.status(201).json({ success: true, data: conv });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create group.' });
  }
}

// ── Get Messages for a Conversation ──────────────────────────────────────────
export async function getMessages(req, res) {
  try {
    const { id: conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user.id;
    const skip = (Number(page) - 1) * Number(limit);

    // Verify user is a member
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership) return res.status(403).json({ success: false, message: 'Not a member of this conversation.' });

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' },
        skip,
        take: Number(limit),
        include: {
          Sender: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.message.count({ where: { conversationId } }),
    ]);

    // Mark as read
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: new Date() },
    });

    res.json({ success: true, data: messages, meta: { total, page: Number(page), limit: Number(limit) } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load messages.' });
  }
}

// ── Send Message (REST fallback — real-time uses Socket.IO) ──────────────────
export async function sendMessage(req, res) {
  try {
    const { id: conversationId } = req.params;
    const { content, type = 'TEXT' } = req.body;
    const userId = req.user.id;

    if (!content) return res.status(400).json({ success: false, message: 'Message content is required.' });

    // Verify membership
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership) return res.status(403).json({ success: false, message: 'Not a member of this conversation.' });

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

    res.status(201).json({ success: true, data: message });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
}

// ── Consultation Requests ────────────────────────────────────────────────────
export async function getConsultations(req, res) {
  try {
    const userId = req.user.id;
    const consultations = await prisma.consultationRequest.findMany({
      where: {
        OR: [{ requestingDoctorId: userId }, { targetDoctorId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        RequestingDoctor: { select: { fullName: true, email: true } },
        TargetDoctor: { select: { fullName: true, email: true } },
      },
    });
    res.json({ success: true, data: consultations });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load consultations.' });
  }
}

export async function createConsultation(req, res) {
  try {
    const { targetDoctorId, context, patientId } = req.body;
    const requestingDoctorId = req.user.id;

    if (!targetDoctorId) return res.status(400).json({ success: false, message: 'targetDoctorId is required.' });

    const consultation = await prisma.consultationRequest.create({
      data: {
        id: randomUUID(),
        requestingDoctorId,
        targetDoctorId,
        patientId: patientId || null,
        context: context || null,
        updatedAt: new Date(),
      },
    });

    // Create notification for target doctor
    await prisma.staffNotification.create({
      data: {
        id: randomUUID(),
        userId: targetDoctorId,
        type: 'CONSULTATION_REQUEST',
        message: `Dr. ${req.user.fullName} has requested a consultation.`,
        relatedId: consultation.id,
      },
    });

    res.status(201).json({ success: true, data: consultation });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create consultation request.' });
  }
}

export async function updateConsultationStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user.id;

    const consultation = await prisma.consultationRequest.findUnique({ where: { id } });
    if (!consultation) return res.status(404).json({ success: false, message: 'Consultation not found.' });

    // Only the target doctor can accept/reject
    if (['ACCEPTED', 'REJECTED'].includes(status) && consultation.targetDoctorId !== userId) {
      return res.status(403).json({ success: false, message: 'Only the target doctor can accept or reject.' });
    }

    const updated = await prisma.consultationRequest.update({
      where: { id },
      data: { status, updatedAt: new Date() },
    });

    // If accepted, create a private consultation conversation
    if (status === 'ACCEPTED' && !consultation.conversationId) {
      const conv = await prisma.conversation.create({
        data: {
          id: randomUUID(),
          type: 'PRIVATE',
          name: `Consultation #${id.slice(0, 8)}`,
          updatedAt: new Date(),
          Members: {
            create: [
              { id: randomUUID(), userId: consultation.requestingDoctorId },
              { id: randomUUID(), userId: consultation.targetDoctorId },
            ],
          },
        },
      });
      await prisma.consultationRequest.update({
        where: { id },
        data: { conversationId: conv.id },
      });
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update consultation.' });
  }
}

// ── Notifications ─────────────────────────────────────────────────────────────
export async function getNotifications(req, res) {
  try {
    const userId = req.user.id;
    const notifications = await prisma.staffNotification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: notifications });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load notifications.' });
  }
}

export async function markNotificationRead(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const n = await prisma.staffNotification.findUnique({ where: { id } });
    if (!n || n.userId !== userId) return res.status(404).json({ success: false, message: 'Not found.' });
    await prisma.staffNotification.update({ where: { id }, data: { isRead: true } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to mark notification.' });
  }
}
