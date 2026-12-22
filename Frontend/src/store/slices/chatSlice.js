import { createSlice } from '@reduxjs/toolkit';

const chatSlice = createSlice({
  name: 'chat',
  initialState: {
    conversations: [],
    activeConversationId: null,
    messages: {}, // conversationId -> array of messages
    receipts: {}, // messageId -> receipt object
    onlineUsers: {}, // userId -> { isOnline: boolean, lastSeen: string }
    typingUsers: {}, // conversationId -> array of userIds
    activeView: 'chats', // 'chats' | 'groups' | 'archived' | 'settings' | 'profile'
  },
  reducers: {
    setConversations: (state, action) => {
      state.conversations = action.payload;
    },
    upsertConversation: (state, action) => {
      const conv = action.payload;
      const index = state.conversations.findIndex((c) => c._id === conv._id);
      if (index > -1) {
        state.conversations[index] = { ...state.conversations[index], ...conv };
      } else {
        state.conversations.unshift(conv);
      }
      // Re-sort by lastMessageAt descending
      state.conversations.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0));
    },
    setActiveConversationId: (state, action) => {
      state.activeConversationId = action.payload;
      // Clear unread count for this conversation
      const conv = state.conversations.find((c) => c._id === action.payload);
      if (conv) conv.unreadCount = 0;
    },
    setMessagesForConversation: (state, action) => {
      const { conversationId, messages } = action.payload;
      state.messages[conversationId] = messages;
    },
    addMessage: (state, action) => {
      const { conversationId, message } = action.payload;
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = [];
      }
      // Check duplicate or update optimistic message
      const existingIdx = state.messages[conversationId].findIndex(
        (m) => m._id === message._id || (message.clientTempId && m.clientTempId === message.clientTempId)
      );
      if (existingIdx > -1) {
        state.messages[conversationId][existingIdx] = {
          ...state.messages[conversationId][existingIdx],
          ...message,
        };
      } else {
        state.messages[conversationId].push(message);
      }

      // Update conversation last message
      const conv = state.conversations.find((c) => c._id === conversationId);
      if (conv) {
        conv.lastMessage = message;
        conv.lastMessageAt = message.createdAt;
        if (state.activeConversationId !== conversationId) {
          conv.unreadCount = (conv.unreadCount || 0) + 1;
        }
      }
    },
    updateMessageStatus: (state, action) => {
      const { messageId, conversationId, updates } = action.payload;
      const list = state.messages[conversationId];
      if (list) {
        const msg = list.find((m) => m._id === messageId);
        if (msg) Object.assign(msg, updates);
      }
    },
    setUserPresence: (state, action) => {
      const { userId, isOnline, lastSeen } = action.payload;
      state.onlineUsers[userId] = { isOnline, lastSeen };
    },
    setTyping: (state, action) => {
      const { conversationId, userId, isTyping } = action.payload;
      if (!state.typingUsers[conversationId]) {
        state.typingUsers[conversationId] = [];
      }
      if (isTyping) {
        if (!state.typingUsers[conversationId].includes(userId)) {
          state.typingUsers[conversationId].push(userId);
        }
      } else {
        state.typingUsers[conversationId] = state.typingUsers[conversationId].filter(
          (id) => id !== userId
        );
      }
    },
    setActiveView: (state, action) => {
      state.activeView = action.payload;
    },
  },
});

export const {
  setConversations,
  upsertConversation,
  setActiveConversationId,
  setMessagesForConversation,
  addMessage,
  updateMessageStatus,
  setUserPresence,
  setTyping,
  setActiveView,
} = chatSlice.actions;

export default chatSlice.reducer;
