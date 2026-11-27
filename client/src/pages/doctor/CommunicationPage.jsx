/**
 * MediQueue Connect — Doctor Communication Page
 * Route: /doctor/communication
 *
 * Full real-time messaging interface:
 * - Left: conversation list (private + group) with search
 * - Center: message thread with Socket.IO real-time
 * - Top: doctor search to start new conversations
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import api from '../../config/apiClient';
import { useAuth } from '../../context/AuthContext';

// ── Helpers ──────────────────────────────────────────────────────────────────
function Avatar({ name, size = 'md', online = false }) {
  const s = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm';
  return (
    <div className="relative flex-shrink-0">
      <div className={`${s} rounded-full bg-teal-600 text-white flex items-center justify-center font-bold`}>
        {name?.charAt(0) || '?'}
      </div>
      {online && (
        <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-400 rounded-full border-2 border-white" />
      )}
    </div>
  );
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

function getConvName(conv, myId) {
  if (conv.type === 'GROUP') return conv.name || 'Group Chat';
  const other = conv.Members?.find(m => m.User?.id !== myId);
  return other?.User?.fullName || 'Unknown';
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function CommunicationPage() {
  const { user, token } = useAuth();

  // State
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [typingUsers, setTypingUsers] = useState(new Set());

  // Doctor search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  // Consultation state
  const [showConsultModal, setShowConsultModal] = useState(false);
  const [consultTargetId, setConsultTargetId] = useState('');
  const [consultContext, setConsultContext] = useState('');

  // Refs
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const activeConvRef = useRef(null);
  activeConvRef.current = activeConv;

  // ── Socket.IO setup ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!token) return;

    const socket = io('http://localhost:5000', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join_conversations');
    });

    socket.on('new_message', (msg) => {
      // Add message to current conversation if it's the active one
      if (msg.conversationId === activeConvRef.current?.id) {
        setMessages(prev => {
          // Avoid duplicates
          if (prev.some(m => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        // Mark as read
        socket.emit('mark_read', { conversationId: msg.conversationId });
      }
      // Update conversation list unread count
      setConversations(prev => prev.map(c => {
        if (c.id !== msg.conversationId) return c;
        const isActive = msg.conversationId === activeConvRef.current?.id;
        return {
          ...c,
          Messages: [msg],
          unreadCount: isActive ? 0 : (c.unreadCount || 0) + 1,
        };
      }));
    });

    socket.on('user_typing', ({ userId }) => {
      setTypingUsers(prev => new Set([...prev, userId]));
    });
    socket.on('user_stopped_typing', ({ userId }) => {
      setTypingUsers(prev => { const s = new Set(prev); s.delete(userId); return s; });
    });

    socket.on('user_online', ({ userId }) => setOnlineUsers(prev => new Set([...prev, userId])));
    socket.on('user_offline', ({ userId }) => setOnlineUsers(prev => { const s = new Set(prev); s.delete(userId); return s; }));

    return () => { socket.disconnect(); };
  }, [token]);

  // ── Load conversations ────────────────────────────────────────────────────
  const loadConversations = useCallback(() => {
    api.get('/api/conversations')
      .then(r => setConversations(r.data.data || []))
      .catch(console.error);
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // ── Load messages when conversation changes ───────────────────────────────
  useEffect(() => {
    if (!activeConv) { setMessages([]); return; }
    api.get(`/api/conversations/${activeConv.id}/messages`)
      .then(r => setMessages(r.data.data || []))
      .catch(console.error);
    // Reset unread count
    setConversations(prev => prev.map(c => c.id === activeConv.id ? { ...c, unreadCount: 0 } : c));
  }, [activeConv?.id]);

  // ── Auto-scroll to bottom ─────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Send message ──────────────────────────────────────────────────────────
  async function handleSend() {
    if (!text.trim() || !activeConv || sending) return;
    setSending(true);
    const content = text.trim();
    setText('');

    if (socketRef.current?.connected) {
      socketRef.current.emit('send_message', { conversationId: activeConv.id, content }, () => {});
    } else {
      // REST fallback
      try {
        const r = await api.post(`/api/conversations/${activeConv.id}/messages`, { content });
        setMessages(prev => [...prev, r.data.data]);
      } catch (err) { console.error(err); }
    }
    setSending(false);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    // Typing indicator
    if (socketRef.current && activeConv) {
      socketRef.current.emit('typing_start', { conversationId: activeConv.id });
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current?.emit('typing_stop', { conversationId: activeConv.id });
      }, 2000);
    }
  }

  // ── Doctor search ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    const timer = setTimeout(() => {
      setSearching(true);
      api.get(`/api/doctor-search?q=${encodeURIComponent(searchQuery)}`)
        .then(r => setSearchResults(r.data.data || []))
        .catch(console.error)
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function startConversation(targetUserId) {
    try {
      const r = await api.post('/api/conversations/private', { targetUserId });
      const conv = r.data.data;
      setShowSearch(false);
      setSearchQuery('');
      setSearchResults([]);
      loadConversations();
      setActiveConv(conv);
    } catch (err) { console.error(err); }
  }

  // ── Request consultation ──────────────────────────────────────────────────
  async function sendConsultation() {
    if (!consultTargetId) return;
    try {
      await api.post('/api/consultations', { targetDoctorId: consultTargetId, context: consultContext });
      setShowConsultModal(false);
      setConsultContext('');
      alert('Consultation request sent!');
    } catch (err) { alert('Failed to send consultation.'); }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  const otherDoctor = activeConv?.type === 'PRIVATE'
    ? activeConv.Members?.find(m => m.User?.id !== user?.id)
    : null;
  const isOtherOnline = otherDoctor ? onlineUsers.has(otherDoctor.User?.id) : false;

  return (
    <div className="flex h-screen bg-gray-50">
      {/* ── LEFT SIDEBAR ──────────────────────────────────────────────── */}
      <aside className="w-80 bg-white border-r border-gray-200 flex flex-col flex-shrink-0">
        {/* Header */}
        <div className="px-4 py-4 border-b border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-lg font-bold text-gray-900">
              <span className="text-teal-600">Medi</span>Queue Connect
            </h1>
            <button onClick={() => setShowSearch(!showSearch)}
              className="w-8 h-8 bg-teal-600 text-white rounded-full flex items-center justify-center hover:bg-teal-700 transition-colors text-sm font-bold"
              title="New Conversation">+</button>
          </div>
          {/* Doctor search */}
          {showSearch && (
            <div className="relative">
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search doctors by name…"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none"
                autoFocus
              />
              {(searchResults.length > 0 || searching) && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-10 max-h-56 overflow-y-auto">
                  {searching ? (
                    <div className="px-4 py-3 text-sm text-gray-400">Searching…</div>
                  ) : searchResults.map(doc => (
                    <button key={doc.id} onClick={() => startConversation(doc.User?.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 text-left transition-colors">
                      <Avatar name={doc.User?.fullName} size="sm" online={onlineUsers.has(doc.User?.id)} />
                      <div>
                        <div className="text-sm font-medium text-gray-900">{doc.User?.fullName}</div>
                        <div className="text-xs text-gray-400">{doc.Department?.name}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-400">
              <p className="text-3xl mb-2">💬</p>
              <p>No conversations yet.</p>
              <p className="mt-1">Click + to start one.</p>
            </div>
          ) : conversations.map(conv => {
            const name = getConvName(conv, user?.id);
            const lastMsg = conv.Messages?.[0];
            const isActive = activeConv?.id === conv.id;
            const otherMember = conv.type === 'PRIVATE' ? conv.Members?.find(m => m.User?.id !== user?.id) : null;
            const online = otherMember ? onlineUsers.has(otherMember.User?.id) : false;

            return (
              <button key={conv.id}
                onClick={() => setActiveConv(conv)}
                className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-gray-50
                  ${isActive ? 'bg-teal-50' : 'hover:bg-gray-50'}`}>
                <Avatar name={name} online={online} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className={`text-sm font-medium truncate ${isActive ? 'text-teal-700' : 'text-gray-900'}`}>{name}</span>
                    <span className="text-xs text-gray-400 ml-2 flex-shrink-0">{timeAgo(lastMsg?.createdAt)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs text-gray-400 truncate">
                      {lastMsg ? `${lastMsg.Sender?.fullName?.split(' ')[0] || 'You'}: ${lastMsg.content}` : 'No messages yet'}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="ml-2 flex-shrink-0 w-5 h-5 bg-teal-600 text-white text-xs rounded-full flex items-center justify-center font-bold">
                        {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Consultation Request Button */}
        <div className="p-3 border-t border-gray-100">
          <button onClick={() => setShowConsultModal(true)}
            className="w-full py-2.5 bg-blue-50 text-blue-700 rounded-xl text-sm font-medium hover:bg-blue-100 transition-colors">
            📋 Request Consultation
          </button>
        </div>
      </aside>

      {/* ── CENTER: Chat Area ─────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">
        {!activeConv ? (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
            <p className="text-5xl mb-4">💬</p>
            <p className="text-lg font-medium text-gray-600">Select a conversation</p>
            <p className="text-sm mt-1">or start a new one by clicking +</p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="h-16 bg-white border-b border-gray-200 flex items-center px-5 gap-4">
              <Avatar
                name={activeConv.type === 'GROUP' ? activeConv.name : otherDoctor?.User?.fullName}
                online={isOtherOnline}
              />
              <div>
                <p className="font-semibold text-gray-900">
                  {activeConv.type === 'GROUP' ? activeConv.name : `Dr. ${otherDoctor?.User?.fullName || 'Unknown'}`}
                </p>
                <p className="text-xs text-gray-400">
                  {activeConv.type === 'GROUP'
                    ? `${activeConv.Members?.length || 0} members`
                    : isOtherOnline ? '🟢 Online' : '⚫ Offline'}
                </p>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {messages.length === 0 ? (
                <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                  No messages yet. Say hello!
                </div>
              ) : messages.map(msg => {
                const isMe = msg.senderId === user?.id || msg.Sender?.id === user?.id;
                return (
                  <div key={msg.id} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                    {!isMe && <Avatar name={msg.Sender?.fullName} size="sm" />}
                    <div className={`max-w-[70%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                      {!isMe && (
                        <span className="text-xs text-gray-400 mb-1 px-1">{msg.Sender?.fullName}</span>
                      )}
                      <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        isMe
                          ? 'bg-teal-600 text-white rounded-tr-sm'
                          : 'bg-white border border-gray-100 text-gray-800 shadow-sm rounded-tl-sm'
                      }`}>
                        {msg.content}
                      </div>
                      <span className="text-xs text-gray-400 mt-1 px-1">{timeAgo(msg.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
              {/* Typing indicator */}
              {[...typingUsers].filter(id => id !== user?.id).length > 0 && (
                <div className="flex gap-3">
                  <div className="flex items-center gap-1 px-4 py-2.5 bg-white border border-gray-100 rounded-2xl rounded-tl-sm shadow-sm">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="px-5 py-3 bg-white border-t border-gray-200">
              <div className="flex items-end gap-3">
                <textarea
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message… (Enter to send)"
                  rows={1}
                  className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-teal-400 outline-none resize-none max-h-28 overflow-y-auto"
                  style={{ lineHeight: '1.5' }}
                />
                <button onClick={handleSend} disabled={!text.trim() || sending}
                  className="w-10 h-10 bg-teal-600 text-white rounded-xl flex items-center justify-center disabled:opacity-40 hover:bg-teal-700 transition-colors">
                  ➤
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Consultation Modal ────────────────────────────────────────── */}
      {showConsultModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowConsultModal(false)} />
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Request Consultation</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Target Doctor (User ID)</label>
                <input value={consultTargetId} onChange={e => setConsultTargetId(e.target.value)}
                  placeholder="Paste the doctor's user ID…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Clinical Context</label>
                <textarea value={consultContext} onChange={e => setConsultContext(e.target.value)}
                  rows={4} placeholder="Describe the reason for consultation…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none resize-none" />
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowConsultModal(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
                <button onClick={sendConsultation} disabled={!consultTargetId}
                  className="flex-1 py-2 bg-teal-600 text-white rounded-xl text-sm font-medium hover:bg-teal-700 disabled:opacity-50">Send Request</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
