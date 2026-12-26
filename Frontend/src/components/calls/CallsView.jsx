import React, { useEffect, useState } from 'react';
import {
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Search,
  MessageSquare,
  RefreshCw,
  Clock,
  X,
} from 'lucide-react';
import api from '../../services/api.js';
import { soundEffects } from '../../utils/soundEffects.js';

export const CallsView = ({ currentUserId, onlineUsers, onCallAgain, onOpenChat }) => {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'missed' | 'audio' | 'video'
  const [search, setSearch] = useState('');

  const fetchCalls = async () => {
    setLoading(true);
    try {
      const res = await api.get('/calls');
      setCalls(res.data.callLogs || []);
    } catch {
      setCalls([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalls();
  }, []);

  const formatDuration = (secs) => {
    if (!secs || secs <= 0) return null;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const filteredCalls = calls.filter((call) => {
    const isCaller = call.callerId?._id === currentUserId;
    const peer = call.isGroupCall
      ? {
          _id: call.conversationId?._id,
          displayName: call.conversationId?.groupMeta?.name || 'Group Call',
          username: 'group',
          avatarUrl: call.conversationId?.groupMeta?.avatarUrl || '',
        }
      : isCaller
      ? call.calleeId
      : call.callerId;
    if (!peer) return false;

    if (filter === 'missed' && call.status !== 'missed' && call.status !== 'rejected') return false;
    if (filter === 'audio' && call.callType !== 'audio') return false;
    if (filter === 'video' && call.callType !== 'video') return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const matches =
        peer.displayName?.toLowerCase().includes(q) || peer.username?.toLowerCase().includes(q);
      if (!matches) return false;
    }
    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 aurora-bg overflow-hidden pb-16 md:pb-0">
      {/* Header */}
      <div className="h-16 px-4 sm:px-6 glass-header flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-600 flex items-center justify-center shadow-md shadow-cyan-500/20">
            <Phone className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight leading-none">
              Call History
            </h2>
            <span className="text-[11px] text-slate-400">
              Recent audio & video calls • Tap to call again
            </span>
          </div>
        </div>

        <button
          onClick={() => {
            soundEffects.playClick();
            fetchCalls();
          }}
          className="p-2 glass-card hover:bg-white/10 text-cyan-400 rounded-xl transition cursor-pointer"
          title="Refresh Call History"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Search & Filters */}
      <div className="p-4 sm:px-6 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 glass-panel">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search call history by name or @username..."
            className="w-full pl-10 pr-9 py-2 bg-slate-900/50 border border-white/10 focus:border-cyan-400 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {['all', 'missed', 'audio', 'video'].map((tab) => (
            <button
              key={tab}
              onClick={() => {
                soundEffects.playClick();
                setFilter(tab);
              }}
              className={`px-3 py-1.5 rounded-full capitalize font-semibold transition cursor-pointer shrink-0 ${
                filter === tab
                  ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-sm shadow-cyan-500/25'
                  : 'glass-card text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Call List */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5 chat-wallpaper">
        {loading ? (
          <div className="space-y-3 max-w-3xl mx-auto animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="glass-card rounded-2xl p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-800/80" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-slate-800/80 rounded w-1/3" />
                  <div className="h-3 bg-slate-800/60 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredCalls.length === 0 ? (
          <div className="max-w-md mx-auto text-center py-16 glass-card rounded-3xl p-8">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center mb-4">
              <Phone className="w-8 h-8 text-cyan-400" />
            </div>
            <h3 className="text-base font-bold text-white mb-1">No Calls Yet</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your audio and video call history will appear here with 1-click call-again controls.
            </p>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-2.5">
            {filteredCalls.map((call) => {
              const isCaller = call.callerId?._id === currentUserId;
              const peer = isCaller ? call.calleeId : call.callerId;
              const isMissedOrRejected = call.status === 'missed' || call.status === 'rejected';
              const isOnline = onlineUsers[peer?._id]?.isOnline;
              const durationStr = formatDuration(call.durationSeconds);

              return (
                <div
                  key={call._id}
                  className="glass-card hover:bg-white/10 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition animate-slide-up"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative shrink-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 border border-white/10 flex items-center justify-center font-bold text-white overflow-hidden">
                        {peer?.avatarUrl ? (
                          <img src={peer.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          peer?.displayName?.[0]?.toUpperCase() || 'U'
                        )}
                      </div>
                      {isOnline && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-slate-900 rounded-full" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-sm text-white truncate">
                          {peer?.displayName || 'Unknown User'}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300 uppercase font-semibold">
                          {call.callType}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs mt-0.5">
                        {isMissedOrRejected ? (
                          <span className="flex items-center gap-1 text-rose-400 font-medium">
                            <PhoneMissed className="w-3.5 h-3.5" />
                            <span>{call.status === 'rejected' ? 'Declined' : 'Missed'}</span>
                          </span>
                        ) : isCaller ? (
                          <span className="flex items-center gap-1 text-cyan-400 font-medium">
                            <PhoneOutgoing className="w-3.5 h-3.5" />
                            <span>Outgoing</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-emerald-400 font-medium">
                            <PhoneIncoming className="w-3.5 h-3.5" />
                            <span>Incoming</span>
                          </span>
                        )}

                        {durationStr && (
                          <span className="flex items-center gap-1 text-slate-400 font-mono text-[11px]">
                            <Clock className="w-3 h-3" />
                            {durationStr}
                          </span>
                        )}

                        <span className="text-[11px] text-slate-500">
                          • {new Date(call.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Call Again & Chat Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {call.conversationId && (
                      <button
                        onClick={() => onOpenChat(call.conversationId)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer"
                        title="Open Chat"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => onCallAgain(peer, call.conversationId, 'audio')}
                      className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-white border border-cyan-400/25 transition cursor-pointer"
                      title="Audio Call Again"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onCallAgain(peer, call.conversationId, 'video')}
                      className="p-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500 text-indigo-300 hover:text-white border border-indigo-400/25 transition cursor-pointer"
                      title="Video Call Again"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
