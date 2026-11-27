/**
 * SocketContext.jsx
 * Single shared Socket.IO connection for the entire app.
 *
 * - Connects when the user is authenticated (JWT in auth.token).
 * - Anonymous visitors also connect (no auth) for public queue updates.
 * - Exposes `socket`, `isConnected`, `joinTicketRoom(ticketId)`, etc.
 * - Cleans up event listeners and disconnects on logout / unmount.
 */

import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

// Backend Socket.IO URL — Vite dev proxy only handles HTTP, WS goes direct.
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function SocketProvider({ children }) {
  const { user, token } = useAuth();
  const socketRef   = useRef(null);
  const [isConnected, setIsConnected]   = useState(false);
  const [onlineUsers, setOnlineUsers]   = useState(new Set());

  useEffect(() => {
    // Disconnect existing socket if token/user changes (logout / re-login)
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    }

    // Build connection options — include token only when authenticated
    const socketOpts = {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 8000,
    };

    if (token) {
      socketOpts.auth = { token };
    }

    const socket = io(SOCKET_URL, socketOpts);
    socketRef.current = socket;

    // ── Core lifecycle events ──────────────────────────────────────────────
    socket.on('connect', () => {
      console.log('[Socket] Connected', socket.id);
      setIsConnected(true);

      // Always join conversation rooms (noop if not authenticated on server side)
      socket.emit('join_conversations');

      // Join role-based rooms
      if (user?.role === 'ADMIN' || user?.role === 'RECEPTIONIST') {
        socket.emit('join_admin_room');
      }
      if (user?.role === 'DOCTOR' && user?.doctorId) {
        socket.emit('join_doctor_room', { doctorId: user.doctorId });
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      setIsConnected(false);
    });

    socket.on('connect_error', (err) => {
      console.warn('[Socket] Connection error:', err.message);
    });

    // ── Online presence ────────────────────────────────────────────────────
    socket.on('user_online',  ({ userId }) => setOnlineUsers(prev => new Set([...prev, userId])));
    socket.on('user_offline', ({ userId }) => setOnlineUsers(prev => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    }));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [token, user?.role, user?.doctorId]); // reconnect if auth changes

  // ── Helpers exposed to consumers ──────────────────────────────────────────
  /** Join a room to receive updates for a specific queue ticket (patient use). */
  const joinTicketRoom = useCallback((ticketId) => {
    if (socketRef.current?.connected && ticketId) {
      socketRef.current.emit('join_ticket_room', { ticketId });
    }
  }, []);

  /** Join a room for all tickets under a specific doctor (admin/reception use). */
  const joinDoctorRoom = useCallback((doctorId) => {
    if (socketRef.current?.connected && doctorId) {
      socketRef.current.emit('join_doctor_room', { doctorId });
    }
  }, []);

  const value = {
    socket: socketRef.current,
    isConnected,
    onlineUsers,
    isOnline: (userId) => onlineUsers.has(userId),
    joinTicketRoom,
    joinDoctorRoom,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
