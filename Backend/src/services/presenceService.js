// Pure In-Memory Presence & Typing State Service (Multi-device socket tracking)
const userSockets = new Map(); // userId -> Set<socketId>
const userLastSeen = new Map(); // userId -> Date ISO string
const typingTimers = new Map(); // `${conversationId}:${userId}` -> expiry timestamp

export const setUserOnline = async (userId, socketId) => {
  if (!userSockets.has(userId)) {
    userSockets.set(userId, new Set());
  }
  userSockets.get(userId).add(socketId);
};

export const setUserOffline = async (userId, socketId) => {
  const sockets = userSockets.get(userId);
  if (sockets) {
    sockets.delete(socketId);
    if (sockets.size === 0) {
      userSockets.delete(userId);
      const now = new Date().toISOString();
      userLastSeen.set(userId, now);
      return { isOffline: true, lastSeen: now };
    }
    return { isOffline: false };
  }
  const now = new Date().toISOString();
  userLastSeen.set(userId, now);
  return { isOffline: true, lastSeen: now };
};

export const getUserPresence = async (userId) => {
  const sockets = userSockets.get(userId);
  const isOnline = Boolean(sockets && sockets.size > 0);
  const lastSeen = userLastSeen.get(userId);
  return {
    isOnline,
    lastSeen: lastSeen ? new Date(lastSeen) : null,
  };
};

export const setTypingState = async (conversationId, userId, isTyping) => {
  const key = `${conversationId}:${userId}`;
  if (isTyping) {
    typingTimers.set(key, Date.now() + 4000);
  } else {
    typingTimers.delete(key);
  }
};
