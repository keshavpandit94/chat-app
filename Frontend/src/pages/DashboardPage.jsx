import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  MessageSquare,
  Users,
  Archive,
  Settings,
  LogOut,
  Search,
  Plus,
  Send,
  Paperclip,
  Smile,
  Mic,
  Square,
  Pin,
  Reply,
  Trash2,
  X,
  Phone,
  VideoIcon,
  Volume2,
  VolumeX,
  Sparkles,
  Zap,
  Gem,
  ArrowLeft,
  Info,
  WifiOff,
  ChevronUp,
  MoreVertical,
  FileText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { socketService } from '../services/socket.js';
import {
  setConversations,
  upsertConversation,
  setActiveConversationId,
  setMessagesForConversation,
  addMessage,
  updateMessageStatus,
  setUserPresence,
  setTyping,
  setActiveView,
} from '../store/slices/chatSlice.js';
import { logoutAction, updateUser } from '../store/slices/authSlice.js';
import { soundEffects } from '../utils/soundEffects.js';
import { triggerConfetti } from '../utils/confetti.js';
import { MessageBubble } from '../components/chat/MessageBubble.jsx';

// Lazy-loaded drawers & modals for smaller initial bundle
const ProfileDetailsDrawer = lazy(() =>
  import('../components/drawers/ProfileDetailsDrawer.jsx').then((m) => ({ default: m.ProfileDetailsDrawer }))
);
const SettingsModal = lazy(() =>
  import('../components/modals/SettingsModal.jsx').then((m) => ({ default: m.SettingsModal }))
);
const GroupCreateModal = lazy(() =>
  import('../components/modals/GroupCreateModal.jsx').then((m) => ({ default: m.GroupCreateModal }))
);
const ReportModal = lazy(() =>
  import('../components/modals/ReportModal.jsx').then((m) => ({ default: m.ReportModal }))
);
const ForwardModal = lazy(() =>
  import('../components/modals/ForwardModal.jsx').then((m) => ({ default: m.ForwardModal }))
);
const MediaLightboxModal = lazy(() =>
  import('../components/modals/MediaLightboxModal.jsx').then((m) => ({ default: m.MediaLightboxModal }))
);
const CallOverlayModal = lazy(() =>
  import('../components/modals/CallOverlayModal.jsx').then((m) => ({ default: m.CallOverlayModal }))
);
const CallsView = lazy(() =>
  import('../components/calls/CallsView.jsx').then((m) => ({ default: m.CallsView }))
);

export const DashboardPage = () => {
  const dispatch = useDispatch();
  const { user, accessToken } = useSelector((state) => state.auth);
  const {
    conversations,
    activeConversationId,
    messages,
    onlineUsers,
    typingUsers,
    activeView,
  } = useSelector((state) => state.chat);

  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [replyingTo, setReplyingTo] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [mediaRecorder, setMediaRecorder] = useState(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // all, direct, groups, unread, archived
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [mediaQualityChoice, setMediaQualityChoice] = useState(
    user?.settings?.mediaUploadQuality || 'compressed'
  );
  const [isSocketConnected, setIsSocketConnected] = useState(true);

  // Audio Sound UI State
  const [isMuted, setIsMuted] = useState(soundEffects.isMuted());
  const [soundVolume, setSoundVolume] = useState(soundEffects.getVolume());
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);

  // Modals / Drawers / Search
  const [lightboxMedia, setLightboxMedia] = useState(null);
  const [showDetailsDrawer, setShowDetailsDrawer] = useState(false);
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [addMembersQuery, setAddMembersQuery] = useState('');
  const [addMembersResults, setAddMembersResults] = useState([]);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);

  // In-chat search & menu
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [chatSearchResults, setChatSearchResults] = useState([]);
  const [showChatMenu, setShowChatMenu] = useState(false);

  // WebRTC Calling State (Phase 2 & Phase 3)
  const [callState, setCallState] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [groupRemotePeers, setGroupRemotePeers] = useState([]); // [{ userId, peerUser, stream }]
  const [iceState, setIceState] = useState('new');
  const peerConnectionRef = useRef(null);
  const groupPeersPcsRef = useRef({});
  const groupPendingIceRef = useRef({});
  const callTimeoutRef = useRef(null);
  const localStreamRef = useRef(null);
  const callStateRef = useRef(null);
  const pendingIceRef = useRef([]);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const activeConversationIdRef = useRef(activeConversationId);
  const userRef = useRef(user);
  const conversationsRef = useRef(conversations);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    userRef.current = user;
    if (user?.settings?.mediaUploadQuality) {
      setMediaQualityChoice(user.settings.mediaUploadQuality);
    }
  }, [user]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const cleanupCall = () => {
    soundEffects.stopRingtone();
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    Object.values(groupPeersPcsRef.current).forEach((pc) => pc?.close?.());
    groupPeersPcsRef.current = {};
    groupPendingIceRef.current = {};
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setGroupRemotePeers([]);
    setCallState(null);
    setIceState('new');
  };

  const getIceServers = () => {
    const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    if (import.meta.env.VITE_TURN_URL) {
      iceServers.push({
        urls: import.meta.env.VITE_TURN_URL,
        username: import.meta.env.VITE_TURN_USERNAME || '',
        credential: import.meta.env.VITE_TURN_CREDENTIAL || '',
      });
    }
    return iceServers;
  };

  const createGroupPeerConnection = (targetUserId, peerUser = null) => {
    if (groupPeersPcsRef.current[targetUserId]) {
      groupPeersPcsRef.current[targetUserId].close();
    }
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketService.getSocket()?.emit('call:ice-candidate', {
          targetUserId,
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      if (event.track?.kind === 'video') {
        setCallState((prev) => (prev ? { ...prev, callType: 'video' } : prev));
      }
      const stream =
        event.streams && event.streams[0]
          ? new MediaStream(event.streams[0].getTracks())
          : new MediaStream([event.track]);

      setGroupRemotePeers((prev) => {
        const existing = prev.find((p) => p.userId === targetUserId);
        if (existing) {
          return prev.map((p) =>
            p.userId === targetUserId ? { ...p, stream, peerUser: peerUser || p.peerUser } : p
          );
        }
        return [...prev, { userId: targetUserId, peerUser, stream }];
      });
      setIceState('connected');
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    groupPeersPcsRef.current[targetUserId] = pc;
    return pc;
  };

  const createPeerConnection = (targetUserId) => {
    const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    if (import.meta.env.VITE_TURN_URL) {
      iceServers.push({
        urls: import.meta.env.VITE_TURN_URL,
        username: import.meta.env.VITE_TURN_USERNAME || '',
        credential: import.meta.env.VITE_TURN_CREDENTIAL || '',
      });
    }
    const pc = new RTCPeerConnection({ iceServers });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const socket = socketService.getSocket();
        socket?.emit('call:ice-candidate', {
          targetUserId,
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      if (event.track?.kind === 'video') {
        setCallState((prev) => (prev ? { ...prev, callType: 'video' } : prev));
      }
      if (event.streams && event.streams[0]) {
        setRemoteStream(new MediaStream(event.streams[0].getTracks()));
      } else if (event.track) {
        setRemoteStream((prev) => {
          const stream = prev ? new MediaStream(prev.getTracks()) : new MediaStream();
          stream.addTrack(event.track);
          return stream;
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      setIceState(pc.iceConnectionState);
      if (pc.iceConnectionState === 'failed') {
        toast.error('Call connection lost. Check your network or TURN settings.');
      }
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    peerConnectionRef.current = pc;
    return pc;
  };

  // Local instant preview URL for selected attachment
  useEffect(() => {
    if (!selectedFile) {
      setSelectedFilePreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setSelectedFilePreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  // 1. Initialize Socket.IO connection and global listeners
  useEffect(() => {
    if (!accessToken) return;

    const socket = socketService.connect(accessToken);
    setIsSocketConnected(socket.connected);

    socket.on('connect', () => setIsSocketConnected(true));
    socket.on('disconnect', () => setIsSocketConnected(false));

    socket.on('presence:update', (data) => {
      dispatch(setUserPresence(data));
    });

    socket.on('message:new', ({ conversationId, message }) => {
      dispatch(addMessage({ conversationId, message }));

      const currentActiveId = activeConversationIdRef.current;
      const currentUser = userRef.current;
      const senderIdStr = typeof message.senderId === 'object' ? message.senderId?._id : message.senderId;

      if (senderIdStr !== currentUser?._id) {
        soundEffects.playReceive();
      }

      if (currentActiveId === conversationId && senderIdStr !== currentUser?._id) {
        socket.emit('message:read', {
          conversationId,
          messageIds: [message._id],
        });
      } else {
        socket.emit('message:delivered', {
          messageId: message._id,
          conversationId,
        });
      }
    });

    socket.on('conversation:updated', ({ conversationId, lastMessage, lastMessageAt }) => {
      const exists = conversationsRef.current.some((c) => c._id === conversationId);
      if (!exists) {
        fetchConversations();
      } else {
        dispatch(upsertConversation({ _id: conversationId, lastMessage, lastMessageAt }));
      }
    });

    socket.on('message:delivered_receipt', ({ messageId, conversationId }) => {
      dispatch(updateMessageStatus({ messageId, conversationId, updates: { deliveryStatus: 'delivered' } }));
    });

    socket.on('message:read_receipt', ({ messageIds, conversationId }) => {
      messageIds?.forEach((mId) => {
        dispatch(updateMessageStatus({ messageId: mId, conversationId, updates: { deliveryStatus: 'read' } }));
      });
    });

    socket.on('typing:update', ({ conversationId, userId, isTyping }) => {
      if (userId !== userRef.current?._id) {
        dispatch(setTyping({ conversationId, userId, isTyping }));
      }
    });

    socket.on('message:reaction_updated', ({ messageId, conversationId, reactions }) => {
      dispatch(updateMessageStatus({ messageId, conversationId, updates: { reactions } }));
    });

    socket.on('message:pin_updated', ({ messageId, conversationId, isPinned }) => {
      dispatch(updateMessageStatus({ messageId, conversationId, updates: { isPinned } }));
    });

    socket.on('message:edited', ({ messageId, conversationId, content, isEdited }) => {
      dispatch(updateMessageStatus({ messageId, conversationId, updates: { content, isEdited } }));
    });

    socket.on('message:deleted', ({ messageId, conversationId, deleteForEveryone, content }) => {
      dispatch(
        updateMessageStatus({
          messageId,
          conversationId,
          updates: { deletedForEveryone: deleteForEveryone, content, attachments: [], isPinned: false },
        })
      );
    });

    // WebRTC Call Signaling Listeners
    socket.on('call:incoming', ({ callId, caller, conversationId, callType }) => {
      if (callStateRef.current) {
        socket.emit('call:reject', { callerId: caller._id, reason: 'User is busy on another call', callId });
        return;
      }
      soundEffects.playRingtone();
      setCallState({
        callId,
        status: 'incoming',
        callType,
        peerUser: caller,
        conversationId,
      });
    });

    socket.on('call:accepted', async ({ accepterId }) => {
      if (callTimeoutRef.current) {
        clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
      }
      soundEffects.stopRingtone();
      setCallState((prev) => (prev ? { ...prev, status: 'connected' } : prev));
      try {
        const pc = createPeerConnection(accepterId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { targetUserId: accepterId, offer });
      } catch (err) {
        console.error('[Call] Offer error:', err);
        toast.error('Failed to establish media connection');
        cleanupCall();
      }
    });

    socket.on('call:rejected', ({ reason }) => {
      soundEffects.playCallEnd();
      toast.error(reason || 'Call declined');
      cleanupCall();
    });

    socket.on('groupCall:incoming', ({ callId, conversationId, groupName, groupAvatar, callType, caller }) => {
      if (callStateRef.current) return;
      soundEffects.playRingtone();
      setCallState({
        callId,
        isGroupCall: true,
        groupName,
        status: 'incoming',
        callType,
        peerUser: {
          _id: caller?._id,
          displayName: `${groupName} (${caller?.displayName || 'Member'})`,
          avatarUrl: groupAvatar || caller?.avatarUrl,
        },
        conversationId,
      });
    });

    socket.on('groupCall:peer-joined', async ({ peerUser }) => {
      if (!peerUser?._id || !callStateRef.current?.isGroupCall) return;
      if (callTimeoutRef.current) {
        clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
      }
      soundEffects.stopRingtone();
      setCallState((prev) => (prev ? { ...prev, status: 'connected' } : prev));
      try {
        const pc = createGroupPeerConnection(peerUser._id, peerUser);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { targetUserId: peerUser._id, offer });
      } catch (err) {
        console.error('[GroupCall] Offer error:', err);
      }
    });

    socket.on('groupCall:peer-left', ({ userId: leftId }) => {
      if (groupPeersPcsRef.current[leftId]) {
        groupPeersPcsRef.current[leftId].close();
        delete groupPeersPcsRef.current[leftId];
      }
      setGroupRemotePeers((prev) => prev.filter((p) => p.userId !== leftId));
    });

    socket.on('call:offer', async ({ fromUserId, offer }) => {
      try {
        if (callStateRef.current?.isGroupCall) {
          const pc = groupPeersPcsRef.current[fromUserId] || createGroupPeerConnection(fromUserId);
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          const pending = groupPendingIceRef.current[fromUserId] || [];
          for (const cand of pending) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          }
          groupPendingIceRef.current[fromUserId] = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('call:answer', { targetUserId: fromUserId, answer });
          return;
        }

        const pc = peerConnectionRef.current || createPeerConnection(fromUserId);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        for (const cand of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('call:answer', { targetUserId: fromUserId, answer });
      } catch (err) {
        console.error('[Call] Answer error:', err);
        cleanupCall();
      }
    });

    socket.on('call:answer', async ({ fromUserId, answer }) => {
      try {
        if (callStateRef.current?.isGroupCall) {
          const pc = groupPeersPcsRef.current[fromUserId];
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(answer));
            const pending = groupPendingIceRef.current[fromUserId] || [];
            for (const cand of pending) {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            groupPendingIceRef.current[fromUserId] = [];
          }
          return;
        }

        if (peerConnectionRef.current) {
          await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
          for (const cand of pendingIceRef.current) {
            await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(cand));
          }
          pendingIceRef.current = [];
        }
      } catch (err) {
        console.error('[Call] Remote description error:', err);
      }
    });

    socket.on('call:ice-candidate', async ({ fromUserId, candidate }) => {
      try {
        if (callStateRef.current?.isGroupCall) {
          const pc = groupPeersPcsRef.current[fromUserId];
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } else {
            if (!groupPendingIceRef.current[fromUserId]) groupPendingIceRef.current[fromUserId] = [];
            groupPendingIceRef.current[fromUserId].push(candidate);
          }
          return;
        }

        if (peerConnectionRef.current && peerConnectionRef.current.remoteDescription) {
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          pendingIceRef.current.push(candidate);
        }
      } catch (err) {
        console.error('[Call] ICE candidate error:', err);
      }
    });

    socket.on('call:ended', () => {
      soundEffects.playCallEnd();
      toast('Call ended');
      cleanupCall();
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('presence:update');
      socket.off('message:new');
      socket.off('conversation:updated');
      socket.off('message:delivered_receipt');
      socket.off('message:read_receipt');
      socket.off('typing:update');
      socket.off('message:reaction_updated');
      socket.off('message:pin_updated');
      socket.off('message:edited');
      socket.off('message:deleted');
      socket.off('call:incoming');
      socket.off('call:accepted');
      socket.off('call:rejected');
      socket.off('call:offer');
      socket.off('call:answer');
      socket.off('call:ice-candidate');
      socket.off('call:ended');
    };
  }, [accessToken, dispatch]);

  // 2. Fetch Conversations List
  const fetchConversations = async () => {
    try {
      const res = await api.get('/conversations');
      dispatch(setConversations(res.data.conversations));
    } catch (err) {
      console.error('Failed to load conversations', err);
    } finally {
      setIsLoadingConversations(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  // 3. Active conversation setup
  useEffect(() => {
    if (!activeConversationId) return;

    setShowChatSearch(false);
    setChatSearchQuery('');
    setChatSearchResults([]);

    const socket = socketService.getSocket();
    if (socket) {
      socket.emit('conversation:join', { conversationId: activeConversationId });
    }

    const loadMessages = async () => {
      setIsLoadingMessages(true);
      try {
        const res = await api.get(`/messages/conversation/${activeConversationId}`);
        dispatch(
          setMessagesForConversation({
            conversationId: activeConversationId,
            messages: res.data.messages,
          })
        );
        setHasMoreMessages(Boolean(res.data.hasMore));

        const unreadIds = res.data.messages
          .filter((m) => m.senderId?._id !== user._id)
          .map((m) => m._id);

        if (unreadIds.length > 0 && socket) {
          socket.emit('message:read', {
            conversationId: activeConversationId,
            messageIds: unreadIds,
          });
        }
      } catch (err) {
        console.error('Failed to load messages', err);
      } finally {
        setIsLoadingMessages(false);
      }
    };

    loadMessages();

    return () => {
      if (socket) {
        socket.emit('conversation:leave', { conversationId: activeConversationId });
      }
    };
  }, [activeConversationId, dispatch, user?._id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages[activeConversationId]?.length]);

  // Load Older Messages (Pagination)
  const handleLoadOlderMessages = async () => {
    const currentMsgs = messages[activeConversationId] || [];
    if (currentMsgs.length === 0) return;

    try {
      const oldestDate = currentMsgs[0].createdAt;
      const res = await api.get(
        `/messages/conversation/${activeConversationId}?before=${encodeURIComponent(oldestDate)}`
      );
      setHasMoreMessages(Boolean(res.data.hasMore));
      if (res.data.messages?.length > 0) {
        dispatch(
          setMessagesForConversation({
            conversationId: activeConversationId,
            messages: [...res.data.messages, ...currentMsgs],
          })
        );
      }
    } catch {
      toast.error('Could not load older messages');
    }
  };

  // User Search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearchingUsers(false);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        setIsSearchingUsers(true);
        const res = await api.get(`/users/search?q=${encodeURIComponent(searchQuery)}`);
        setSearchResults(res.data.users);
      } catch (err) {
        console.error('Search failed', err);
      }
    }, 300);

    return () => clearTimeout(delay);
  }, [searchQuery]);

  // In-Chat Message Search
  useEffect(() => {
    if (!chatSearchQuery.trim() || !activeConversationId) {
      setChatSearchResults([]);
      return;
    }

    const delay = setTimeout(async () => {
      try {
        const res = await api.get(
          `/messages/conversation/${activeConversationId}/search?q=${encodeURIComponent(chatSearchQuery)}`
        );
        setChatSearchResults(res.data.messages || []);
      } catch {
        setChatSearchResults([]);
      }
    }, 250);

    return () => clearTimeout(delay);
  }, [chatSearchQuery, activeConversationId]);

  const handleStartDirectChat = async (targetUser) => {
    soundEffects.playClick();
    try {
      const res = await api.post('/conversations/direct', { targetUserId: targetUser._id });
      await fetchConversations();
      dispatch(setActiveConversationId(res.data.conversation._id));
      setSearchQuery('');
      setSearchResults([]);
      setIsSearchingUsers(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not start conversation');
    }
  };

  const handleInputChange = (e) => {
    setMessageInput(e.target.value);
    const socket = socketService.getSocket();
    if (!socket || !activeConversationId) return;

    socket.emit('typing:start', { conversationId: activeConversationId });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { conversationId: activeConversationId });
    }, 2000);
  };

  // Sync browser tab title with total unread messages
  useEffect(() => {
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) PravahChat` : 'PravahChat — Real-Time Messaging';
    return () => {
      document.title = 'PravahChat — Real-Time Messaging';
    };
  }, [conversations]);

  // Dispatch helper (Socket.IO with REST API fallback + failed retry support)
  const dispatchMessagePayload = async (payload, optimisticMessage) => {
    const socket = socketService.getSocket();
    dispatch(addMessage({ conversationId: payload.conversationId, message: optimisticMessage }));

    const markFailed = () => {
      dispatch(
        updateMessageStatus({
          messageId: payload.clientTempId,
          conversationId: payload.conversationId,
          updates: { deliveryStatus: 'failed', retryPayload: payload },
        })
      );
    };

    if (socket && socket.connected) {
      socket.emit('message:send', payload, (ack) => {
        if (ack?.error) {
          toast.error(ack.error);
          markFailed();
          return;
        }
        if (ack?.status === 'ok' && ack.message) {
          dispatch(
            updateMessageStatus({
              messageId: payload.clientTempId,
              conversationId: payload.conversationId,
              updates: { ...ack.message, retryPayload: null },
            })
          );
        }
      });
    } else {
      try {
        const res = await api.post('/messages', payload);
        if (res.data?.message) {
          dispatch(
            updateMessageStatus({
              messageId: payload.clientTempId,
              conversationId: payload.conversationId,
              updates: { ...res.data.message, retryPayload: null },
            })
          );
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to send message');
        markFailed();
      }
    }
  };

  const handleRetryMessage = async (failedMsg) => {
    if (!failedMsg?.retryPayload) return;
    await dispatchMessagePayload(failedMsg.retryPayload, {
      ...failedMsg,
      deliveryStatus: 'sent',
    });
  };

  const attachSelectedFile = (file) => {
    if (!file) return;
    setSelectedFile(file);
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
      setSelectedFilePreview(URL.createObjectURL(file));
    } else {
      setSelectedFilePreview(null);
    }
  };

  const handleComposerPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          attachSelectedFile(file);
          toast.success('Image pasted from clipboard');
          break;
        }
      }
    }
  };

  const handleComposerDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      attachSelectedFile(file);
      toast.success(`Attached ${file.name}`);
    }
  };

  // Send Message (with instant optimistic media preview)
  const handleSendMessage = async (e) => {
    e?.preventDefault();
    if ((!messageInput.trim() && !selectedFile) || !activeConversationId) return;

    soundEffects.playSend();
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const caption = messageInput.trim();
    const fileToUpload = selectedFile;
    const previewUrl = selectedFilePreview;

    let inferredType = 'text';
    let optimisticAttachments = [];

    if (fileToUpload) {
      if (fileToUpload.type.startsWith('image/')) inferredType = 'image';
      else if (fileToUpload.type.startsWith('video/')) inferredType = 'video';
      else if (fileToUpload.type.startsWith('audio/')) inferredType = 'audio';
      else inferredType = 'file';

      optimisticAttachments = [
        {
          url: previewUrl,
          fileName: fileToUpload.name,
          fileSize: fileToUpload.size,
          mimeType: fileToUpload.type,
          type: inferredType,
          isUploading: true,
        },
      ];
    }

    const optimisticMessage = {
      _id: tempId,
      clientTempId: tempId,
      conversationId: activeConversationId,
      senderId: {
        _id: user?._id,
        username: user?.username,
        displayName: user?.displayName,
        avatarUrl: user?.avatarUrl,
      },
      content: caption,
      type: inferredType,
      attachments: optimisticAttachments,
      replyTo: replyingTo
        ? {
            _id: replyingTo._id,
            content: replyingTo.content,
            senderId: replyingTo.senderId,
          }
        : null,
      createdAt: new Date().toISOString(),
      deliveryStatus: 'sent',
    };

    const replyToId = replyingTo ? replyingTo._id : null;
    setMessageInput('');
    setSelectedFile(null);
    setReplyingTo(null);

    // Show optimistic message immediately in chat stream
    dispatch(addMessage({ conversationId: activeConversationId, message: optimisticMessage }));

    let attachments = [];
    let messageType = 'text';

    if (fileToUpload) {
      try {
        const formData = new FormData();
        formData.append('file', fileToUpload);
        formData.append('quality', mediaQualityChoice);
        const uploadRes = await api.post('/media/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        attachments.push(uploadRes.data.file);
        messageType = uploadRes.data.file.type;

        // Replace local blob preview with uploaded URL immediately
        dispatch(
          updateMessageStatus({
            messageId: tempId,
            conversationId: activeConversationId,
            updates: { attachments, type: messageType },
          })
        );
      } catch {
        toast.error('Media upload failed');
        dispatch(
          updateMessageStatus({
            messageId: tempId,
            conversationId: activeConversationId,
            updates: { attachments: [], content: `${caption ? caption + ' ' : ''}[Upload failed]` },
          })
        );
        return;
      }
    }

    const payload = {
      conversationId: activeConversationId,
      clientTempId: tempId,
      content: caption,
      type: messageType,
      attachments,
      replyTo: replyToId,
    };

    await dispatchMessagePayload(payload, { ...optimisticMessage, attachments, type: messageType });
  };

  // Voice Note Recording (with Optimistic UI & REST fallback)
  const startRecording = async () => {
    soundEffects.playRecordStart();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        const file = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });

        const formData = new FormData();
        formData.append('file', file);
        formData.append('isVoiceNote', 'true');

        try {
          const uploadRes = await api.post('/media/upload', formData);
          const tempId = `voice_${Date.now()}`;
          soundEffects.playSend();

          const payload = {
            conversationId: activeConversationId,
            clientTempId: tempId,
            content: 'Voice message',
            type: 'voice',
            attachments: [uploadRes.data.file],
          };

          const optimistic = {
            _id: tempId,
            clientTempId: tempId,
            conversationId: activeConversationId,
            senderId: {
              _id: user?._id,
              username: user?.username,
              displayName: user?.displayName,
              avatarUrl: user?.avatarUrl,
            },
            content: 'Voice message',
            type: 'voice',
            attachments: [uploadRes.data.file],
            createdAt: new Date().toISOString(),
            deliveryStatus: 'sent',
          };

          await dispatchMessagePayload(payload, optimistic);
        } catch {
          toast.error('Failed to send voice message');
        }
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecordingVoice(true);
      setVoiceSeconds(0);
    } catch {
      toast.error('Microphone access denied');
    }
  };

  const stopRecording = () => {
    soundEffects.playRecordStop();
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      mediaRecorder.stream.getTracks().forEach((track) => track.stop());
      setIsRecordingVoice(false);
      setMediaRecorder(null);
    }
  };

  const cancelRecording = () => {
    soundEffects.playRecordStop();
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stream.getTracks().forEach((track) => track.stop());
      setIsRecordingVoice(false);
      setMediaRecorder(null);
      setVoiceSeconds(0);
      toast('Voice recording cancelled');
    }
  };

  useEffect(() => {
    let interval;
    if (isRecordingVoice) {
      interval = setInterval(() => setVoiceSeconds((s) => s + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [isRecordingVoice]);

  // Reactions
  const handleAddReaction = (messageId, emoji) => {
    soundEffects.playReaction();
    if (['🎉', '❤️', '🔥', '✨'].includes(emoji)) {
      triggerConfetti(0.6, 0.5);
    }
    const socket = socketService.getSocket();
    if (socket && activeConversationId) {
      socket.emit('message:reaction', {
        messageId,
        conversationId: activeConversationId,
        emoji,
      });
    }
  };

  // Pin Message (Single REST call — backend broadcasts message:pin_updated)
  const handlePinMessage = async (messageId) => {
    soundEffects.playClick();
    try {
      const res = await api.patch(`/messages/${messageId}/pin`);
      dispatch(
        updateMessageStatus({
          messageId,
          conversationId: activeConversationId,
          updates: { isPinned: res.data.isPinned },
        })
      );
      if (res.data.isPinned) {
        triggerConfetti(0.5, 0.2);
      }
      toast.success(res.data.isPinned ? 'Message pinned' : 'Message unpinned');
    } catch {
      toast.error('Could not pin message');
    }
  };

  // Edit Message
  const handleEditMessage = async (messageId, newContent) => {
    soundEffects.playClick();
    try {
      await api.patch(`/messages/${messageId}`, { content: newContent });
      dispatch(
        updateMessageStatus({
          messageId,
          conversationId: activeConversationId,
          updates: { content: newContent, isEdited: true },
        })
      );
      toast.success('Message updated');
    } catch {
      toast.error('Could not edit message');
    }
  };

  // Forward Message
  const handleForwardMessage = async (targetConversationId) => {
    if (!forwardingMessage) return;
    soundEffects.playSend();
    const tempId = `fwd_${Date.now()}`;
    const payload = {
      conversationId: targetConversationId,
      clientTempId: tempId,
      content: forwardingMessage.content,
      type: forwardingMessage.type || 'text',
      attachments: forwardingMessage.attachments || [],
      forwardFrom: forwardingMessage._id,
    };

    const optimistic = {
      _id: tempId,
      clientTempId: tempId,
      conversationId: targetConversationId,
      senderId: {
        _id: user?._id,
        username: user?.username,
        displayName: user?.displayName,
        avatarUrl: user?.avatarUrl,
      },
      ...payload,
      createdAt: new Date().toISOString(),
      deliveryStatus: 'sent',
    };

    setForwardingMessage(null);
    await dispatchMessagePayload(payload, optimistic);
    toast.success('Message forwarded');
  };

  // Delete Message
  const handleDeleteMessage = async (messageId, deleteForEveryone = false) => {
    soundEffects.playRecordStop();
    try {
      await api.delete(`/messages/${messageId}`, { data: { deleteForEveryone } });
      toast.success('Message deleted');
      const res = await api.get(`/messages/conversation/${activeConversationId}`);
      dispatch(setMessagesForConversation({ conversationId: activeConversationId, messages: res.data.messages }));
    } catch {
      toast.error('Could not delete message');
    }
  };

  // Archive / Unarchive Conversation
  const handleToggleArchive = async (convId) => {
    soundEffects.playClick();
    try {
      const res = await api.patch(`/conversations/${convId}/archive`);
      await fetchConversations();
      toast.success(res.data.isArchived ? 'Chat archived' : 'Chat unarchived');
    } catch {
      toast.error('Failed to update archive status');
    }
  };

  const scrollToMessage = (msgId) => {
    soundEffects.playClick();
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const bubble = el.querySelector('.msg-bubble');
      if (bubble) {
        bubble.classList.add('ring-2', 'ring-amber-400', 'ring-offset-2', 'ring-offset-[#0c1317]');
        setTimeout(() => {
          bubble.classList.remove('ring-2', 'ring-amber-400', 'ring-offset-2', 'ring-offset-[#0c1317]');
        }, 2200);
      }
    }
  };

  const toggleSound = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundEffects.setMuted(nextMuted);
    if (!nextMuted) {
      soundEffects.playReceive();
      toast.success('Audio sound effects enabled');
    } else {
      toast('Audio sound effects muted');
    }
  };

  const handleVolumeChange = (newVol) => {
    setSoundVolume(newVol);
    soundEffects.setVolume(newVol);
    if (isMuted) {
      setIsMuted(false);
      soundEffects.setMuted(false);
    }
    soundEffects.playClick();
  };

  const handleLogout = async () => {
    soundEffects.playClick();
    const storedRt = sessionStorage.getItem('__RT__');
    try {
      await api.post('/auth/logout', storedRt ? { refreshToken: storedRt } : {});
      sessionStorage.removeItem('__RT__');
      dispatch(logoutAction());
      toast.success('Logged out');
    } catch {
      sessionStorage.removeItem('__RT__');
      dispatch(logoutAction());
    }
  };

  const handleAddMembersToGroup = async (selectedIds) => {
    soundEffects.playClick();
    try {
      await api.post(`/conversations/${activeConversationId}/members`, { memberIds: selectedIds });
      await fetchConversations();
      setShowAddMembersModal(false);
      setAddMembersResults([]);
      setAddMembersQuery('');
      toast.success('Members added successfully!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add members');
    }
  };

  const handleToggleBlock = async () => {
    if (!otherParticipant) return;
    soundEffects.playClick();
    try {
      const res = await api.post(`/users/block/${otherParticipant._id}`);
      const updatedBlocked = res.data.isBlocked
        ? [...(user?.blockedUsers || []), otherParticipant._id]
        : (user?.blockedUsers || []).filter((id) => id !== otherParticipant._id);
      dispatch(updateUser({ ...user, blockedUsers: updatedBlocked }));
      toast.success(res.data.message);
    } catch {
      toast.error('Block operation failed');
    }
  };

  const handleClearChatHistory = async () => {
    soundEffects.playRecordStop();
    try {
      await api.delete(`/conversations/${activeConversationId}/clear`);
      dispatch(setMessagesForConversation({ conversationId: activeConversationId, messages: [] }));
      toast.success('Chat history cleared');
    } catch {
      toast.error('Failed to clear chat');
    }
  };

  const handleDeleteConversation = async () => {
    soundEffects.playRecordStop();
    try {
      await api.delete(`/conversations/${activeConversationId}`);
      await fetchConversations();
      dispatch(setActiveConversationId(null));
      setShowDetailsDrawer(false);
      toast.success(activeConv?.type === 'group' ? 'Group deleted' : 'Chat deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete');
    }
  };

  const handleLeaveGroup = async () => {
    soundEffects.playRecordStop();
    try {
      await api.delete(`/conversations/${activeConversationId}/members/${user._id}`);
      await fetchConversations();
      dispatch(setActiveConversationId(null));
      setShowDetailsDrawer(false);
      toast.success('Left group');
    } catch {
      toast.error('Could not leave group');
    }
  };

  const activeConv = conversations.find((c) => c._id === activeConversationId);
  const otherParticipant =
    activeConv?.type === 'direct'
      ? activeConv.participants?.find((p) => p._id !== user?._id)
      : null;

  const getMediaWithFallback = async (wantVideo, preferredFacing = 'user') => {
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: wantVideo ? { facingMode: preferredFacing } : false,
      });
      return { stream, actualVideo: wantVideo };
    } catch (err) {
      if (wantVideo && err?.name !== 'NotAllowedError') {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
        toast('Camera unavailable — continuing as audio call');
        return { stream: audioOnlyStream, actualVideo: false };
      }
      throw err;
    }
  };

  const startCall = async (callType = 'audio', overridePeer = null, overrideConvId = null) => {
    soundEffects.init();
    const isGroup = !overridePeer && activeConv?.type === 'group';
    const targetPeer = overridePeer || otherParticipant;
    const targetConvId = overrideConvId || activeConv?._id;
    if (!targetConvId || (!isGroup && !targetPeer)) {
      toast('Select a conversation to start a call');
      return;
    }
    const socket = socketService.getSocket();
    if (!socket || !socket.connected) {
      toast.error('Live connection required for calling');
      return;
    }
    try {
      const { stream, actualVideo } = await getMediaWithFallback(callType === 'video', facingMode);
      stream.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
      const effectiveType = actualVideo ? 'video' : 'audio';
      localStreamRef.current = stream;
      setLocalStream(stream);

      if (isGroup) {
        setCallState({
          status: 'outgoing',
          isGroupCall: true,
          groupName: activeConv.groupMeta?.name || 'Group Call',
          targetOnline: true,
          callType: effectiveType,
          peerUser: {
            displayName: activeConv.groupMeta?.name || 'Group Call',
            avatarUrl: activeConv.groupMeta?.avatarUrl || '',
          },
          conversationId: targetConvId,
        });

        socket.emit(
          'groupCall:initiate',
          { conversationId: targetConvId, callType: effectiveType },
          (ack) => {
            if (ack?.error) {
              toast.error(ack.error);
              cleanupCall();
            } else if (ack?.callId) {
              setCallState((prev) =>
                prev
                  ? {
                      ...prev,
                      callId: ack.callId,
                      targetOnline: Boolean(ack.targetOnline),
                      status: 'connected',
                    }
                  : prev
              );
            }
          }
        );
        return;
      }

      setCallState({
        status: 'outgoing',
        targetOnline: false,
        callType: effectiveType,
        peerUser: targetPeer,
        conversationId: targetConvId,
      });

      socket.emit(
        'call:initiate',
        {
          targetUserId: targetPeer._id,
          conversationId: targetConvId,
          callType: effectiveType,
        },
        (ack) => {
          if (ack?.error) {
            toast.error(ack.error);
            cleanupCall();
          } else if (ack?.callId) {
            setCallState((prev) =>
              prev
                ? {
                    ...prev,
                    callId: ack.callId,
                    targetOnline: Boolean(ack.targetOnline),
                  }
                : prev
            );
            callTimeoutRef.current = setTimeout(() => {
              if (callStateRef.current?.status === 'outgoing') {
                toast('No answer — missed call recorded');
                endCall();
              }
            }, 35000);
          }
        }
      );
    } catch (err) {
      toast.error(
        err?.name === 'NotAllowedError'
          ? 'Microphone/Camera permission blocked. Allow access in browser site settings.'
          : 'Unable to access microphone or camera'
      );
      cleanupCall();
    }
  };

  const acceptCall = async () => {
    soundEffects.init();
    const current = callStateRef.current;
    if (!current || !current.conversationId) return;
    soundEffects.stopRingtone();
    try {
      const { stream, actualVideo } = await getMediaWithFallback(current.callType === 'video', facingMode);
      stream.getAudioTracks().forEach((t) => {
        t.enabled = true;
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const socket = socketService.getSocket();
      if (current.isGroupCall) {
        setCallState((prev) =>
          prev ? { ...prev, status: 'connected', callType: actualVideo ? 'video' : 'audio' } : prev
        );
        socket?.emit('groupCall:join', {
          callId: current.callId,
          conversationId: current.conversationId,
        });
        return;
      }

      createPeerConnection(current.peerUser._id);
      setCallState((prev) =>
        prev ? { ...prev, status: 'connected', callType: actualVideo ? 'video' : 'audio' } : prev
      );
      socket?.emit('call:accept', {
        callerId: current.peerUser._id,
        conversationId: current.conversationId,
        callType: actualVideo ? 'video' : 'audio',
        callId: current.callId,
      });
    } catch (err) {
      toast.error(
        err?.name === 'NotAllowedError'
          ? 'Microphone/Camera permission blocked. Allow access in browser site settings.'
          : 'Unable to access microphone or camera'
      );
      rejectCall();
    }
  };

  const rejectCall = () => {
    const current = callStateRef.current;
    soundEffects.playCallEnd();
    if (current?.peerUser?._id) {
      const socket = socketService.getSocket();
      socket?.emit('call:reject', {
        callerId: current.peerUser._id,
        reason: 'Call declined',
        callId: current.callId,
      });
    }
    cleanupCall();
  };

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState('user');

  const switchCamera = async () => {
    const pc = peerConnectionRef.current;
    if (!localStreamRef.current) return;
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newCamStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextMode } },
      });
      const newVideoTrack = newCamStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldVideoTrack) {
        oldVideoTrack.stop();
        localStreamRef.current.removeTrack(oldVideoTrack);
      }
      localStreamRef.current.addTrack(newVideoTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

      const videoSender = pc?.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
      }
      setFacingMode(nextMode);
      toast.success(nextMode === 'user' ? 'Switched to front camera' : 'Switched to back camera');
    } catch {
      toast.error('Could not switch camera on this device');
    }
  };

  const toggleVideoCall = async () => {
    const pc = peerConnectionRef.current;
    const current = callStateRef.current;
    if (!pc || !localStreamRef.current || !current?.peerUser?._id) return;

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;

      localStreamRef.current.addTrack(videoTrack);
      pc.addTrack(videoTrack, localStreamRef.current);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      setCallState((prev) => (prev ? { ...prev, callType: 'video' } : prev));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const socket = socketService.getSocket();
      socket?.emit('call:offer', { targetUserId: current.peerUser._id, offer });
      toast.success('Switched to video call');
    } catch {
      toast.error('Camera permission denied or unavailable');
    }
  };

  const toggleScreenShare = async () => {
    const pc = peerConnectionRef.current;
    if (!pc || !localStreamRef.current) return;

    const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (!videoSender) return;

    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        await videoSender.replaceTrack(screenTrack);
        setIsScreenSharing(true);

        screenTrack.onended = async () => {
          const camTrack = localStreamRef.current?.getVideoTracks()[0];
          if (camTrack && peerConnectionRef.current) {
            await videoSender.replaceTrack(camTrack).catch(() => {});
          }
          setIsScreenSharing(false);
        };
      } catch {
        toast.error('Screen sharing cancelled or unavailable');
      }
    } else {
      const camTrack = localStreamRef.current.getVideoTracks()[0];
      if (camTrack) {
        await videoSender.replaceTrack(camTrack);
      }
      setIsScreenSharing(false);
    }
  };

  const endCall = () => {
    setIsScreenSharing(false);
    const current = callStateRef.current;
    soundEffects.playCallEnd();
    const socket = socketService.getSocket();
    if (current?.isGroupCall && current?.callId) {
      socket?.emit('groupCall:leave', { callId: current.callId });
    } else if (current?.peerUser?._id) {
      socket?.emit('call:end', {
        targetUserId: current.peerUser._id,
        callId: current.callId,
      });
    }
    cleanupCall();
  };

  const isOtherUserOnline = otherParticipant ? onlineUsers[otherParticipant._id]?.isOnline : false;
  const isTypingNow = activeConversationId && typingUsers[activeConversationId]?.length > 0;
  const isGroupAdmin =
    activeConv?.type === 'group' &&
    activeConv.groupMeta?.admins?.some((a) => (typeof a === 'object' ? a._id : a) === user?._id);
  const isUserBlocked = user?.blockedUsers?.some(
    (b) => (typeof b === 'object' ? b._id : b) === otherParticipant?._id
  );

  const activeMessages = messages[activeConversationId] || [];
  const conversationMedia = activeMessages.flatMap((m) =>
    (m.attachments || []).map((att) => ({ ...att, messageCreatedAt: m.createdAt }))
  );

  const filteredConversations = conversations.filter((c) => {
    if (activeTab === 'archived') return Boolean(c.isArchived);
    if (c.isArchived) return false;
    if (activeTab === 'direct') return c.type === 'direct';
    if (activeTab === 'groups') return c.type === 'group';
    if (activeTab === 'unread') return (c.unreadCount || 0) > 0;
    return true;
  });

  return (
    <div className="flex flex-col md:flex-row h-[100dvh] w-full max-w-full aurora-bg text-gray-100 overflow-hidden select-none font-sans">
      {/* 1. Ultra-Modern Left Navigation Dock (Desktop & Tablet) */}
      <div className="hidden md:flex w-16 lg:w-18 glass-panel border-r border-white/5 flex-col items-center py-5 justify-between shrink-0 z-20 shadow-xl">
        <div className="flex flex-col items-center gap-6">
          <div className="relative group cursor-pointer" onClick={() => setShowSettingsModal(true)}>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-[#22d3ee]/25 transform group-hover:scale-105 transition-all duration-300">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="Avatar" className="w-full h-full rounded-2xl object-cover" />
              ) : (
                user?.displayName?.[0]?.toUpperCase() || 'U'
              )}
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-[#111b21] rounded-full" />
          </div>

          <nav className="flex flex-col gap-3">
            <button
              onClick={() => {
                soundEffects.playClick();
                dispatch(setActiveView('chats'));
                setActiveTab('all');
              }}
              title="All Chats"
              className={`p-3 rounded-2xl transition-all duration-200 cursor-pointer ${
                activeView === 'chats' && activeTab !== 'archived'
                  ? 'bg-[#22d3ee]/15 text-[#22d3ee] shadow-sm shadow-[#22d3ee]/20 border border-[#22d3ee]/30'
                  : 'text-[#94a3b8] hover:bg-slate-800/60 hover:text-gray-100'
              }`}
            >
              <MessageSquare className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                soundEffects.playClick();
                dispatch(setActiveView('chats'));
                setActiveTab('archived');
              }}
              title="Archived Chats"
              className={`p-3 rounded-2xl transition-all duration-200 cursor-pointer ${
                activeView === 'chats' && activeTab === 'archived'
                  ? 'bg-[#22d3ee]/15 text-[#22d3ee] shadow-sm shadow-[#22d3ee]/20 border border-[#22d3ee]/30'
                  : 'text-[#94a3b8] hover:bg-slate-800/60 hover:text-gray-100'
              }`}
            >
              <Archive className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                soundEffects.playClick();
                dispatch(setActiveView('calls'));
              }}
              title="Call History"
              className={`p-3 rounded-2xl transition-all duration-200 cursor-pointer ${
                activeView === 'calls'
                  ? 'bg-[#22d3ee]/15 text-[#22d3ee] shadow-sm shadow-[#22d3ee]/20 border border-[#22d3ee]/30'
                  : 'text-[#94a3b8] hover:bg-slate-800/60 hover:text-gray-100'
              }`}
            >
              <Phone className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                soundEffects.playClick();
                dispatch(setActiveView('chats'));
                setActiveTab('groups');
              }}
              title="Groups"
              className={`p-3 rounded-2xl transition-all duration-200 cursor-pointer ${
                activeView === 'chats' && activeTab === 'groups'
                  ? 'bg-[#22d3ee]/15 text-[#22d3ee] shadow-sm shadow-[#22d3ee]/20 border border-[#22d3ee]/30'
                  : 'text-[#94a3b8] hover:bg-slate-800/60 hover:text-gray-100'
              }`}
            >
              <Users className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                soundEffects.playClick();
                setShowSettingsModal(true);
              }}
              title="Settings & Privacy Center"
              className="p-3 rounded-2xl text-[#94a3b8] hover:bg-slate-800/60 hover:text-[#22d3ee] transition-all duration-200 cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>
          </nav>
        </div>

        <div className="flex flex-col items-center gap-3 relative">
          <div className="relative">
            <button
              onClick={toggleSound}
              onMouseEnter={() => setShowVolumeSlider(true)}
              title={isMuted ? 'Unmute Sound' : `Sound On (${Math.round(soundVolume * 100)}%)`}
              className={`p-2.5 rounded-2xl transition-all cursor-pointer ${
                isMuted
                  ? 'text-gray-500 hover:text-gray-300 hover:bg-slate-800/60'
                  : 'text-[#22d3ee] bg-[#22d3ee]/15 border border-[#22d3ee]/30'
              }`}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {showVolumeSlider && (
              <div
                onMouseLeave={() => setShowVolumeSlider(false)}
                className="absolute left-14 bottom-0 glass-panel border border-white/10 rounded-2xl p-3 shadow-2xl flex flex-col items-center gap-2 z-50 animate-pop-in"
              >
                <span className="text-[10px] text-[#94a3b8] font-semibold uppercase">Volume</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : soundVolume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-24 accent-[#22d3ee] cursor-pointer"
                />
                <span className="text-xs text-[#22d3ee] font-mono">{Math.round(soundVolume * 100)}%</span>
              </div>
            )}
          </div>

          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2.5 rounded-2xl text-red-400/80 hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Conversations Sidebar (Hidden when viewing Calls page or on mobile inside a chat) */}
      {activeView !== 'calls' && (
        <div
          className={`${
            activeConversationId ? 'hidden md:flex' : 'flex'
          } w-full md:w-80 lg:w-96 flex-1 min-h-0 md:flex-none glass-panel border-r border-white/5 flex-col shrink-0 z-10 pb-16 md:pb-0 overflow-hidden`}
        >
        <div className="p-4 border-b border-white/5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-600 flex items-center justify-center shadow-md shadow-[#22d3ee]/25">
                <MessageSquare className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-white tracking-tight leading-none">PravahChat</h1>
                <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live Sync
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  soundEffects.playClick();
                  setShowGroupModal(true);
                }}
                className="p-2 bg-slate-800/60 hover:bg-white/10 text-[#22d3ee] rounded-xl transition cursor-pointer hover:scale-105"
                title="Create Group"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={handleLogout}
                className="md:hidden p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative group">
            <Search className="w-4 h-4 text-[#94a3b8] group-focus-within:text-[#22d3ee] absolute left-3.5 top-3 transition-colors" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations or users..."
              className="w-full pl-10 pr-9 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/5 focus:border-[#22d3ee] rounded-xl text-xs text-gray-100 placeholder-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#22d3ee]/20 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 text-[#94a3b8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
            {['all', 'direct', 'groups', 'unread', 'archived'].map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  soundEffects.playClick();
                  setActiveTab(tab);
                }}
                className={`px-3 py-1 rounded-full capitalize font-semibold transition-all duration-200 cursor-pointer text-xs shrink-0 ${
                  activeTab === tab
                    ? 'bg-[#22d3ee] text-white shadow-sm shadow-[#22d3ee]/30'
                    : 'bg-slate-800/60 text-[#94a3b8] hover:text-gray-200 hover:bg-white/10'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {isSearchingUsers ? (
            <div className="p-3">
              <span className="text-[11px] font-semibold text-[#94a3b8] uppercase tracking-wider px-2">
                User Search Results
              </span>
              <div className="mt-2 space-y-1">
                {searchResults.map((u) => (
                  <div
                    key={u._id}
                    onClick={() => handleStartDirectChat(u)}
                    className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-800/60 cursor-pointer transition"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#22d3ee] flex items-center justify-center font-bold text-white shrink-0">
                      {u.displayName?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-gray-100 truncate">{u.displayName}</p>
                      <p className="text-xs text-[#94a3b8] truncate">@{u.username}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : isLoadingConversations && filteredConversations.length === 0 ? (
            <div className="p-4 space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-800/60" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 bg-slate-800/60 rounded w-1/2" />
                    <div className="h-3 bg-slate-900/50 backdrop-blur-md rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#94a3b8] flex flex-col items-center gap-3">
              {activeTab === 'groups' ? (
                <>
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-400/20 flex items-center justify-center text-[#22d3ee]">
                    <Users className="w-6 h-6" />
                  </div>
                  <p>You haven't joined or created any groups yet.</p>
                  <button
                    onClick={() => {
                      soundEffects.playClick();
                      setShowGroupModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-semibold text-xs shadow-lg shadow-cyan-500/20 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Create New Group
                  </button>
                </>
              ) : activeTab === 'archived' ? (
                'No archived conversations.'
              ) : (
                'No conversations found. Search above to start chatting!'
              )}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const isSelected = conv._id === activeConversationId;
              const isGroup = conv.type === 'group';
              const partner = !isGroup ? conv.participants?.find((p) => p._id !== user?._id) : null;
              const displayName = isGroup ? conv.groupMeta?.name : partner?.displayName || 'User';
              const isOnline = partner ? onlineUsers[partner._id]?.isOnline : false;

              return (
                <div
                  key={conv._id}
                  onClick={() => {
                    soundEffects.playClick();
                    dispatch(setActiveConversationId(conv._id));
                  }}
                  className={`relative flex items-center gap-3 p-3.5 cursor-pointer transition-all duration-200 group ${
                    isSelected ? 'bg-cyan-500/15 backdrop-blur-md border-l-4 border-[#22d3ee]' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#1f2c34] to-[#2a3942] border border-white/5 flex items-center justify-center font-bold text-gray-200">
                      {isGroup ? (
                        conv.groupMeta?.avatarUrl ? (
                          <img src={conv.groupMeta.avatarUrl} alt="" className="w-full h-full rounded-2xl object-cover" />
                        ) : (
                          <Users className="w-6 h-6 text-[#22d3ee]" />
                        )
                      ) : partner?.avatarUrl ? (
                        <img src={partner.avatarUrl} alt="" className="w-full h-full rounded-2xl object-cover" />
                      ) : (
                        displayName?.[0]?.toUpperCase()
                      )}
                    </div>
                    {!isGroup && isOnline && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-[#111b21] rounded-full animate-pulse" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h3 className="font-semibold text-sm text-gray-100 truncate">{displayName}</h3>
                      <span className="text-[10px] text-[#94a3b8]">
                        {conv.lastMessageAt
                          ? new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : ''}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-xs text-[#94a3b8]">
                      <p className="truncate pr-2">
                        {typingUsers[conv._id]?.length > 0 ? (
                          <span className="text-[#22d3ee] font-medium animate-pulse flex items-center gap-1">
                            <span className="typing-dot" />
                            <span className="typing-dot" />
                            <span className="typing-dot" />
                            typing...
                          </span>
                        ) : (
                          conv.lastMessage?.content || (conv.lastMessage?.type ? `[${conv.lastMessage.type}]` : 'Start conversation')
                        )}
                      </p>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleArchive(conv._id);
                          }}
                          className="hidden group-hover:block p-1 text-[#94a3b8] hover:text-[#22d3ee] transition"
                          title={conv.isArchived ? 'Unarchive' : 'Archive'}
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        {conv.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 bg-[#22d3ee] text-white rounded-full text-[10px] font-bold shadow-sm shadow-[#22d3ee]/40 animate-pulse">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}

      {/* 3. Main Active Stage (Calls Page OR Active Chat) */}
      {activeView === 'calls' ? (
        <Suspense fallback={null}>
          <CallsView
            currentUserId={user?._id}
            onlineUsers={onlineUsers}
            onCallAgain={(peer, convId, type) => startCall(type, peer, convId)}
            onOpenChat={(convId) => {
              dispatch(setActiveView('chats'));
              dispatch(setActiveConversationId(convId));
            }}
          />
        </Suspense>
      ) : activeConv ? (
        <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden aurora-bg relative min-w-0">
          {/* Offline Reconnecting Pill */}
          {!isSocketConnected && (
            <div className="bg-amber-500/20 border-b border-amber-500/30 px-4 py-1.5 text-xs text-amber-300 flex items-center justify-center gap-2 z-20">
              <WifiOff className="w-3.5 h-3.5 animate-pulse" />
              <span>Reconnecting to PravahChat live server... (HTTP fallback active)</span>
            </div>
          )}

          {/* Top Glass Header */}
          <div className="h-16 px-2.5 sm:px-4 md:px-6 glass-header flex items-center justify-between gap-2 shrink-0 z-10 shadow-sm">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                onClick={() => dispatch(setActiveConversationId(null))}
                className="md:hidden p-1.5 text-[#94a3b8] hover:text-white cursor-pointer shrink-0"
                title="Back to chats"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div
                onClick={() => {
                  soundEffects.playClick();
                  setShowDetailsDrawer(!showDetailsDrawer);
                }}
                className="flex items-center gap-3 cursor-pointer group/prof min-w-0"
                title="Click to view full profile & media details"
              >
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#1f2c34] to-[#2a3942] border border-white/10 flex items-center justify-center font-bold text-gray-200 group-hover/prof:border-[#22d3ee] transition-colors">
                    {activeConv.type === 'group' ? (
                      activeConv.groupMeta?.avatarUrl ? (
                        <img src={activeConv.groupMeta.avatarUrl} alt="" className="w-full h-full rounded-xl object-cover" />
                      ) : (
                        <Users className="w-5 h-5 text-[#22d3ee]" />
                      )
                    ) : otherParticipant?.avatarUrl ? (
                      <img src={otherParticipant.avatarUrl} alt="" className="w-full h-full rounded-xl object-cover" />
                    ) : (
                      otherParticipant?.displayName?.[0]?.toUpperCase()
                    )}
                  </div>
                  {activeConv.type !== 'group' && isOtherUserOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-[#111b21] rounded-full" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-bold text-white tracking-tight truncate group-hover/prof:text-[#22d3ee] transition-colors">
                      {activeConv.type === 'group' ? activeConv.groupMeta?.name : otherParticipant?.displayName}
                    </h2>
                    {activeConv.type === 'group' && (
                      <span className="shrink-0 p-0.5 bg-[#22d3ee]/20 text-[#22d3ee] rounded-md" title="Group Chat">
                        <Users className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#94a3b8] flex items-center gap-1.5 truncate">
                    {isTypingNow ? (
                      <span className="text-[#22d3ee] font-medium flex items-center gap-1 animate-pulse">
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        <span className="typing-dot" />
                        typing...
                      </span>
                    ) : activeConv.type === 'group' ? (
                      <span>{activeConv.participants?.length || 0} members • Click for info</span>
                    ) : isOtherUserOnline ? (
                      <span className="text-emerald-400 flex items-center gap-1 font-medium">
                        <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full inline-block animate-ping" /> Online
                      </span>
                    ) : (
                      <span>last seen recently • Click for profile</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1.5 text-[#94a3b8] shrink-0">
              <button
                onClick={() => {
                  soundEffects.playClick();
                  setShowChatSearch(!showChatSearch);
                }}
                className={`p-1.5 sm:p-2 rounded-xl transition cursor-pointer ${
                  showChatSearch ? 'bg-[#22d3ee]/20 text-[#22d3ee]' : 'hover:bg-slate-800/60 hover:text-white'
                }`}
                title="Search Messages in Chat"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                onClick={() => startCall('audio')}
                className="p-1.5 sm:p-2 hover:bg-slate-800/60 rounded-xl transition hover:text-white cursor-pointer"
                title="Voice Call"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                onClick={() => startCall('video')}
                className="p-1.5 sm:p-2 hover:bg-slate-800/60 rounded-xl transition hover:text-white cursor-pointer"
                title="Video Call"
              >
                <VideoIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  soundEffects.playClick();
                  setShowDetailsDrawer(!showDetailsDrawer);
                }}
                className={`p-1.5 sm:p-2 rounded-xl transition cursor-pointer ${
                  showDetailsDrawer ? 'bg-[#22d3ee]/20 text-[#22d3ee]' : 'hover:bg-slate-800/60 hover:text-white'
                }`}
                title="View Profile, Media & Members"
              >
                <Info className="w-4 h-4" />
              </button>

              {/* Quick Chat Options Dropdown (Clear Chat, Archive, Delete Chat) */}
              <div className="relative">
                <button
                  onClick={() => {
                    soundEffects.playClick();
                    setShowChatMenu(!showChatMenu);
                  }}
                  className="p-1.5 sm:p-2 hover:bg-slate-800/60 rounded-xl transition hover:text-white cursor-pointer"
                  title="Chat Options"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {showChatMenu && (
                  <div
                    onMouseLeave={() => setShowChatMenu(false)}
                    className="absolute right-0 top-10 w-48 glass-panel border border-white/10 rounded-2xl p-1.5 shadow-2xl z-40 animate-pop-in space-y-1 text-xs"
                  >
                    <button
                      onClick={() => {
                        setShowChatMenu(false);
                        setShowDetailsDrawer(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800/60 text-gray-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5 text-[#22d3ee]" />
                      <span>{activeConv.type === 'group' ? 'Group Info' : 'Contact Info'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowChatMenu(false);
                        handleToggleArchive(activeConv._id);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800/60 text-gray-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5 text-[#94a3b8]" />
                      <span>{activeConv.isArchived ? 'Unarchive Chat' : 'Archive Chat'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowChatMenu(false);
                        handleClearChatHistory();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800/60 text-gray-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Clear Chat History</span>
                    </button>
                    {activeConv.type === 'group' && (
                      <button
                        onClick={() => {
                          setShowChatMenu(false);
                          handleLeaveGroup();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-amber-500/15 text-amber-300 flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 text-amber-400" />
                        <span>Leave Group</span>
                      </button>
                    )}
                    {(activeConv.type === 'direct' || isGroupAdmin) && (
                      <button
                        onClick={() => {
                          setShowChatMenu(false);
                          handleDeleteConversation();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-500/15 text-red-400 flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        <span>{activeConv.type === 'group' ? 'Delete Group' : 'Delete Chat'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* In-Chat Search Bar */}
          {showChatSearch && (
            <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 z-10 animate-slide-up">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[#22d3ee]" />
                <input
                  type="text"
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Search messages in this conversation..."
                  className="flex-1 bg-transparent text-xs text-white placeholder-[#94a3b8] focus:outline-none"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setShowChatSearch(false);
                    setChatSearchQuery('');
                  }}
                  className="text-[#94a3b8] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {chatSearchResults.length > 0 && (
                <div className="mt-2 max-h-36 overflow-y-auto space-y-1 border-t border-white/5 pt-2">
                  {chatSearchResults.map((resMsg) => (
                    <button
                      key={resMsg._id}
                      onClick={() => {
                        scrollToMessage(resMsg._id);
                        setShowChatSearch(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800/60 text-xs flex justify-between items-center cursor-pointer"
                    >
                      <span className="text-gray-200 truncate pr-3">
                        <strong className="text-[#22d3ee]">{resMsg.senderId?.displayName}: </strong>
                        {resMsg.content}
                      </span>
                      <span className="text-[10px] text-[#94a3b8] shrink-0">
                        {new Date(resMsg.createdAt).toLocaleDateString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sticky Pinned Messages Banner */}
          {(() => {
            const pinnedMsgs = activeMessages.filter((m) => m.isPinned && !m.deletedForEveryone);
            if (pinnedMsgs.length === 0) return null;

            const latestPinned = pinnedMsgs[pinnedMsgs.length - 1];
            return (
              <div className="px-4 py-2 glass-panel backdrop-blur-md border-b border-amber-500/25 flex items-center justify-between z-10 shadow-sm animate-slide-up">
                <div
                  onClick={() => scrollToMessage(latestPinned._id)}
                  className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 flex-1 min-w-0"
                >
                  <div className="p-1.5 bg-amber-500/15 rounded-lg text-amber-400 shrink-0">
                    <Pin className="w-4 h-4 fill-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-amber-400 block uppercase tracking-wider">
                      Pinned Message {pinnedMsgs.length > 1 && `(${pinnedMsgs.length})`}
                    </span>
                    <p className="text-xs text-gray-300 truncate">
                      <strong className="text-white font-semibold">
                        {latestPinned.senderId?.displayName || 'User'}:
                      </strong>{' '}
                      {latestPinned.content || (latestPinned.attachments?.length ? '[Media File]' : 'Pinned message')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handlePinMessage(latestPinned._id)}
                  className="p-1.5 text-[#94a3b8] hover:text-white rounded-lg hover:bg-slate-800/60 transition ml-2 shrink-0 cursor-pointer"
                  title="Unpin message"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })()}

          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 md:px-6 pt-10 pb-4 md:pb-6 space-y-4 relative chat-wallpaper">
            {hasMoreMessages && (
              <div className="flex justify-center pb-2">
                <button
                  onClick={handleLoadOlderMessages}
                  className="px-3.5 py-1.5 glass-card hover:bg-white/10 border border-white/10 rounded-full text-xs text-[#22d3ee] font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Load older messages</span>
                </button>
              </div>
            )}

            {isLoadingMessages && activeMessages.length === 0 ? (
              <div className="space-y-4 py-4 animate-pulse">
                <div className="flex justify-start"><div className="h-12 w-56 bg-slate-800/60 rounded-2xl rounded-tl-xs" /></div>
                <div className="flex justify-end"><div className="h-14 w-64 bg-[#005c4b]/50 rounded-2xl rounded-tr-xs" /></div>
                <div className="flex justify-start"><div className="h-10 w-44 bg-slate-800/60 rounded-2xl rounded-tl-xs" /></div>
              </div>
            ) : null}

            {activeMessages.map((msg) => {
              const senderIdStr = typeof msg.senderId === 'object' ? msg.senderId?._id : msg.senderId;
              const isOwn = senderIdStr === user?._id;
              return (
                <MessageBubble
                  key={msg._id || msg.clientTempId}
                  msg={msg}
                  isOwn={isOwn}
                  isGroup={activeConv.type === 'group'}
                  currentUserId={user?._id}
                  onReact={handleAddReaction}
                  onReply={setReplyingTo}
                  onPin={handlePinMessage}
                  onDelete={handleDeleteMessage}
                  onEdit={handleEditMessage}
                  onForward={setForwardingMessage}
                  onOpenMedia={setLightboxMedia}
                  onRetry={handleRetryMessage}
                />
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Reply Quote Banner */}
          {replyingTo && (
            <div className="px-4 sm:px-6 py-2.5 glass-card backdrop-blur-md border-t border-white/5 flex items-center justify-between text-xs animate-slide-up">
              <div className="flex items-center gap-2.5 min-w-0">
                <Reply className="w-4 h-4 text-[#22d3ee] shrink-0" />
                <div className="min-w-0">
                  <span className="font-semibold text-[#22d3ee]">
                    Replying to {replyingTo.senderId?.displayName}
                  </span>
                  <p className="truncate text-gray-300 max-w-md">{replyingTo.content}</p>
                </div>
              </div>
              <button onClick={() => setReplyingTo(null)} className="text-[#94a3b8] hover:text-white cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Attachment Selected Preview Banner */}
          {selectedFile && (
            <div className="px-3 sm:px-6 py-2.5 glass-card backdrop-blur-md border-t border-white/10 flex items-center justify-between gap-2 text-xs animate-slide-up">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
                {selectedFilePreview && selectedFile.type.startsWith('image/') ? (
                  <img
                    src={selectedFilePreview}
                    alt="Preview"
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 shadow-md shrink-0"
                  />
                ) : selectedFilePreview && selectedFile.type.startsWith('video/') ? (
                  <video
                    src={selectedFilePreview}
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 shadow-md shrink-0"
                    muted
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-cyan-400" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="text-cyan-300 font-semibold truncate block max-w-[180px] sm:max-w-xs">
                    {selectedFile.name}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                {(selectedFile.type.startsWith('image/') || selectedFile.type.startsWith('video/')) && (
                  <div className="flex items-center glass-panel rounded-xl p-0.5 border border-white/10 shadow-sm shrink-0">
                    <button
                      type="button"
                      onClick={() => setMediaQualityChoice('compressed')}
                      className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                        mediaQualityChoice === 'compressed'
                          ? 'bg-[#22d3ee] text-white shadow-xs'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span>Compress</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaQualityChoice('original')}
                      className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                        mediaQualityChoice === 'original'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <Gem className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span>Original HD</span>
                    </button>
                  </div>
                )}
              </div>
              <button onClick={() => setSelectedFile(null)} className="text-[#94a3b8] hover:text-white cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Message Composer & Waveform Recording Studio */}
          <div className="p-2.5 sm:p-4 glass-panel border-t border-white/5 flex items-center gap-1.5 sm:gap-3">
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => setSelectedFile(e.target.files[0])}
              className="hidden"
            />

            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-2 sm:p-3 text-[#94a3b8] hover:text-[#22d3ee] hover:bg-slate-800/60 rounded-2xl transition cursor-pointer shrink-0"
              title="Attach File / Image / Video"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            {isRecordingVoice ? (
              <div className="flex-1 flex flex-wrap items-center justify-between gap-2 bg-slate-800/60 px-3 sm:px-5 py-2.5 sm:py-3 rounded-2xl border border-red-500/30 animate-pop-in min-w-0">
                <div className="flex items-center gap-2 sm:gap-3">
                  <div className="w-3 h-3 bg-red-500 rounded-full animate-radar shrink-0" />
                  <span className="text-red-400 font-semibold text-xs tracking-wider uppercase hidden sm:inline">Recording</span>
                  <div className="flex items-center gap-1 h-5 px-1 sm:px-2">
                    <span className="sound-bar" />
                    <span className="sound-bar" />
                    <span className="sound-bar" />
                    <span className="sound-bar" />
                    <span className="sound-bar" />
                  </div>
                  <span className="font-mono text-xs sm:text-sm text-gray-200">
                    {String(Math.floor(voiceSeconds / 60)).padStart(2, '0')}:
                    {String(voiceSeconds % 60).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    onClick={cancelRecording}
                    className="p-2 hover:bg-red-500/20 text-red-400 rounded-xl transition cursor-pointer"
                    title="Discard"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={stopRecording}
                    className="px-3 sm:px-4 py-2 bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white rounded-xl transition flex items-center gap-1.5 text-xs font-semibold shadow-lg shadow-red-500/25 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" /> Send
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSendMessage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleComposerDrop}
                className="flex-1 flex items-center gap-1.5 sm:gap-2.5 relative min-w-0"
              >
                {showEmojiPicker && (
                  <div className="absolute bottom-14 left-0 glass-panel backdrop-blur-xl border border-white/10 rounded-2xl p-3 shadow-2xl z-40 w-64 max-w-[calc(100vw-4rem)] animate-pop-in">
                    <div className="flex justify-between items-center mb-2 pb-1 border-b border-white/5">
                      <span className="text-[10px] font-bold uppercase text-[#94a3b8]">Quick Emojis</span>
                      <button type="button" onClick={() => setShowEmojiPicker(false)} className="text-[#94a3b8] hover:text-white">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 text-lg">
                      {['😀', '😂', '😍', '🥰', '😎', '🤔', '😭', '👍', '👎', '❤️', '🔥', '🎉', '✨', '🙏', '💯', '🚀', '👀', '👏', '🤝', '🥳', '🤯'].map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            soundEffects.playClick();
                            setMessageInput((prev) => prev + em);
                          }}
                          className="hover:bg-slate-800/60 rounded-lg p-1 transition hover:scale-125 cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playClick();
                    setShowEmojiPicker(!showEmojiPicker);
                  }}
                  className={`p-2 sm:p-3 rounded-2xl transition cursor-pointer shrink-0 ${
                    showEmojiPicker ? 'text-[#22d3ee] bg-slate-800/60' : 'text-[#94a3b8] hover:text-[#22d3ee] hover:bg-slate-800/60'
                  }`}
                  title="Insert Emoji"
                >
                  <Smile className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  value={messageInput}
                  onChange={handleInputChange}
                  onPaste={handleComposerPaste}
                  onFocus={() => setShowEmojiPicker(false)}
                  placeholder="Message..."
                  className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 sm:py-3.5 bg-slate-900/50 backdrop-blur-md backdrop-blur-md border border-white/5 rounded-2xl text-sm text-gray-100 placeholder-[#94a3b8] focus:outline-none focus:border-[#22d3ee] focus:ring-2 focus:ring-[#22d3ee]/20 transition"
                />

                <button
                  type="button"
                  onClick={startRecording}
                  className="p-2 sm:p-3 text-[#94a3b8] hover:text-[#22d3ee] hover:bg-slate-800/60 rounded-2xl transition cursor-pointer shrink-0"
                  title="Record Voice Message"
                >
                  <Mic className="w-5 h-5" />
                </button>

                <button
                  type="submit"
                  disabled={!messageInput.trim() && !selectedFile}
                  className="p-2.5 sm:p-3.5 bg-gradient-to-tr from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 disabled:opacity-40 text-white rounded-2xl transition shadow-lg shadow-[#22d3ee]/25 cursor-pointer active:scale-95 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="hidden md:flex flex-1 flex-col items-center justify-center aurora-bg text-[#94a3b8] p-8 relative overflow-hidden select-none chat-wallpaper">
          <div className="absolute w-96 h-96 bg-[#22d3ee]/10 rounded-full blur-3xl pointer-events-none animate-float" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#111b21] to-[#202c33] border border-white/10 flex items-center justify-center mb-6 shadow-2xl">
            <MessageSquare className="w-12 h-12 text-[#22d3ee]" />
            <Sparkles className="w-6 h-6 text-amber-300 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <h2 className="text-2xl font-extrabold text-white mb-2 tracking-tight">PravahChat</h2>
          <p className="text-sm text-[#94a3b8] text-center max-w-md leading-relaxed">
            Select an existing conversation from the sidebar or start a new chat for ultra-fast, encrypted real-time messaging.
          </p>
        </div>
      )}

      {/* Lazy Modals & Drawers */}
      <Suspense fallback={null}>
        <ProfileDetailsDrawer
          isOpen={showDetailsDrawer}
          onClose={() => setShowDetailsDrawer(false)}
          activeConv={activeConv}
          otherParticipant={otherParticipant}
          isOtherUserOnline={isOtherUserOnline}
          currentUser={user}
          onlineUsers={onlineUsers}
          conversationMedia={conversationMedia}
          isGroupAdmin={isGroupAdmin}
          isUserBlocked={isUserBlocked}
          onRefreshConversations={fetchConversations}
          onToggleBlock={handleToggleBlock}
          onClearHistory={handleClearChatHistory}
          onDeleteConversation={handleDeleteConversation}
          onLeaveGroup={handleLeaveGroup}
          onOpenReport={() => setShowReportModal(true)}
          onOpenAddMembers={() => setShowAddMembersModal(true)}
          onOpenMedia={setLightboxMedia}
          onStartCall={startCall}
        />

        <MediaLightboxModal media={lightboxMedia} onClose={() => setLightboxMedia(null)} />

        <GroupCreateModal
          isOpen={showGroupModal}
          onClose={() => setShowGroupModal(false)}
          onGroupCreated={async (conv) => {
            await fetchConversations();
            dispatch(setActiveConversationId(conv._id));
          }}
        />

        <SettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          user={user}
          onUpdateUser={(updated) => dispatch(updateUser(updated))}
          onAccountDeleted={() => dispatch(logoutAction())}
          onLogout={handleLogout}
        />

        <ReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          targetId={activeConv?.type === 'group' ? activeConv._id : otherParticipant?._id}
          targetType={activeConv?.type === 'group' ? 'group' : 'user'}
        />

        <ForwardModal
          message={forwardingMessage}
          conversations={conversations}
          currentUserId={user?._id}
          onForward={handleForwardMessage}
          onClose={() => setForwardingMessage(null)}
        />

        <CallOverlayModal
          callState={callState}
          localStream={localStream}
          remoteStream={remoteStream}
          groupRemotePeers={groupRemotePeers}
          iceState={iceState}
          isScreenSharing={isScreenSharing}
          facingMode={facingMode}
          onToggleScreenShare={toggleScreenShare}
          onSwitchCamera={switchCamera}
          onToggleVideoCall={toggleVideoCall}
          onAccept={acceptCall}
          onReject={rejectCall}
          onEnd={endCall}
        />
      </Suspense>

      {/* Add Members to Group Modal */}
      {showAddMembersModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="glass-modal rounded-3xl w-full max-w-md p-6 shadow-2xl border border-white/10 animate-pop-in">
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#22d3ee]" />
                <h3 className="text-lg font-bold text-white">Add Group Members</h3>
              </div>
              <button onClick={() => setShowAddMembersModal(false)} className="text-[#94a3b8] hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <input
                type="text"
                value={addMembersQuery}
                onChange={async (e) => {
                  setAddMembersQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setAddMembersResults([]);
                    return;
                  }
                  try {
                    const res = await api.get(`/users/search?q=${encodeURIComponent(e.target.value)}`);
                    const existingIds = activeConv?.participants?.map((p) => p._id) || [];
                    setAddMembersResults(res.data.users.filter((u) => !existingIds.includes(u._id)));
                  } catch (err) {
                    console.error(err);
                  }
                }}
                placeholder="Search user by name or username..."
                className="w-full px-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-sm text-gray-100 focus:outline-none focus:border-[#22d3ee]"
              />

              <div className="max-h-48 overflow-y-auto space-y-1">
                {addMembersResults.map((u) => (
                  <div
                    key={u._id}
                    onClick={() => handleAddMembersToGroup([u._id])}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-800/60 cursor-pointer text-xs transition"
                  >
                    <span>{u.displayName} (@{u.username})</span>
                    <Plus className="w-4 h-4 text-[#22d3ee]" />
                  </div>
                ))}
                {addMembersQuery && addMembersResults.length === 0 && (
                  <p className="text-xs text-[#94a3b8] text-center py-4">No new users found</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      {(!activeConversationId || activeView === 'calls') && (
        <div className="md:hidden fixed bottom-0 inset-x-0 h-16 glass-panel backdrop-blur-xl border-t border-white/10 flex items-center justify-around px-3 z-30">
          <button
            onClick={() => {
              soundEffects.playClick();
              dispatch(setActiveView('chats'));
              setActiveTab('all');
            }}
            className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl transition ${
              activeView === 'chats' && activeTab !== 'archived' && activeTab !== 'groups'
                ? 'text-[#22d3ee]'
                : 'text-[#94a3b8]'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Chats</span>
          </button>

          <button
            onClick={() => {
              soundEffects.playClick();
              dispatch(setActiveView('calls'));
            }}
            className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl transition ${
              activeView === 'calls' ? 'text-[#22d3ee]' : 'text-[#94a3b8]'
            }`}
          >
            <Phone className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Calls</span>
          </button>

          <button
            onClick={() => {
              soundEffects.playClick();
              dispatch(setActiveView('chats'));
              setActiveTab('archived');
            }}
            className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl transition ${
              activeView === 'chats' && activeTab === 'archived' ? 'text-[#22d3ee]' : 'text-[#94a3b8]'
            }`}
          >
            <Archive className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Archived</span>
          </button>

          <button
            onClick={() => {
              soundEffects.playClick();
              dispatch(setActiveView('chats'));
              setActiveTab('groups');
              dispatch(setActiveConversationId(null));
            }}
            className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl transition ${
              activeView === 'chats' && activeTab === 'groups' ? 'text-[#22d3ee]' : 'text-[#94a3b8]'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Groups</span>
          </button>

          <button
            onClick={() => {
              soundEffects.playClick();
              setShowSettingsModal(true);
            }}
            className="flex flex-col items-center gap-0.5 p-1.5 rounded-xl text-[#94a3b8] hover:text-[#22d3ee] transition"
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Settings</span>
          </button>
        </div>
      )}
    </div>
  );
};
