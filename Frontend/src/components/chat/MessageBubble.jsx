import React, { useState } from 'react';
import {
  Check,
  CheckCheck,
  Pin,
  Reply,
  Trash2,
  FileText,
  Download,
  Maximize2,
  Edit3,
  Forward,
  MoreVertical,
  Save,
  X,
  RotateCcw,
} from 'lucide-react';

export const MessageBubble = ({
  msg,
  isOwn,
  isGroup,
  currentUserId,
  onReact,
  onReply,
  onPin,
  onDelete,
  onEdit,
  onForward,
  onOpenMedia,
  onRetry,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(msg.content || '');
  const [showMobileActions, setShowMobileActions] = useState(false);
  const [showDeleteOptions, setShowDeleteOptions] = useState(false);

  // Group reactions by emoji
  const groupedReactions = (msg.reactions || []).reduce((acc, r) => {
    if (!acc[r.emoji]) {
      acc[r.emoji] = { count: 0, userReacted: false };
    }
    acc[r.emoji].count += 1;
    const rUserId = typeof r.userId === 'object' ? r.userId?._id : r.userId;
    if (rUserId === currentUserId) {
      acc[r.emoji].userReacted = true;
    }
    return acc;
  }, {});

  const handleSaveEdit = () => {
    if (!editText.trim() || editText.trim() === msg.content) {
      setIsEditing(false);
      return;
    }
    onEdit(msg._id, editText.trim());
    setIsEditing(false);
  };

  return (
    <div
      id={`msg-${msg._id || msg.clientTempId}`}
      className={`w-full flex ${isOwn ? 'justify-end' : 'justify-start'} group my-2 animate-slide-up relative`}
    >
      {/* Floating Quick Action & Reaction Bar (Overlap hover bridge prevents mouseleave dead-zone) */}
      {!msg.deletedForEveryone && (
        <div
          className={`absolute bottom-[calc(100%-6px)] pb-2 ${
            isOwn ? 'right-1' : 'left-1'
          } ${showMobileActions ? 'flex' : 'hidden group-hover:flex'} z-30`}
        >
          <div className="flex items-center gap-1 bg-slate-900/95 backdrop-blur-xl rounded-2xl px-2.5 py-1.5 border border-white/15 shadow-2xl animate-pop-in">
          {['❤️', '👍', '😂', '🔥', '🎉'].map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                onReact(msg._id, emoji);
                setShowMobileActions(false);
              }}
              className="hover:scale-135 transition-transform text-xs p-0.5 cursor-pointer"
            >
              {emoji}
            </button>
          ))}
          <div className="w-px h-3 bg-white/10 mx-0.5" />
          <button
            onClick={() => {
              onReply(msg);
              setShowMobileActions(false);
            }}
            className="p-1 hover:text-cyan-400 text-slate-400 transition cursor-pointer"
            title="Reply"
          >
            <Reply className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              onForward(msg);
              setShowMobileActions(false);
            }}
            className="p-1 hover:text-cyan-400 text-slate-400 transition cursor-pointer"
            title="Forward"
          >
            <Forward className="w-3.5 h-3.5" />
          </button>
          {isOwn && msg.type === 'text' && (
            <button
              onClick={() => {
                setEditText(msg.content || '');
                setIsEditing(true);
                setShowMobileActions(false);
              }}
              className="p-1 hover:text-sky-400 text-slate-400 transition cursor-pointer"
              title="Edit"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => {
              onPin(msg._id);
              setShowMobileActions(false);
            }}
            className={`p-1 transition cursor-pointer ${
              msg.isPinned ? 'text-amber-400' : 'text-slate-400 hover:text-amber-400'
            }`}
            title={msg.isPinned ? 'Unpin Message' : 'Pin Message'}
          >
            <Pin className={`w-3.5 h-3.5 ${msg.isPinned ? 'fill-amber-400' : ''}`} />
          </button>
          <div className="relative">
            <button
              onClick={() => setShowDeleteOptions(!showDeleteOptions)}
              className="p-1 hover:text-rose-400 text-slate-400 transition cursor-pointer"
              title="Delete Message"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            {showDeleteOptions && (
              <div className="absolute right-0 top-7 glass-modal rounded-xl p-1.5 z-40 w-40 space-y-1 text-xs animate-pop-in">
                <button
                  onClick={() => {
                    onDelete(msg._id, false);
                    setShowDeleteOptions(false);
                    setShowMobileActions(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-slate-200 cursor-pointer"
                >
                  Delete for Me
                </button>
                {isOwn && (
                  <button
                    onClick={() => {
                      onDelete(msg._id, true);
                      setShowDeleteOptions(false);
                      setShowMobileActions(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  >
                    Delete for Everyone
                  </button>
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* Message Bubble Container */}
      <div
        className={`msg-bubble max-w-[85%] sm:max-w-[75%] md:max-w-[65%] min-w-0 break-words rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm relative transition-all duration-200 backdrop-blur-md ${
          isOwn
            ? 'bg-gradient-to-br from-indigo-500/80 via-indigo-600/75 to-violet-600/80 text-white rounded-tr-xs border border-indigo-300/25 shadow-lg shadow-indigo-500/15'
            : 'bg-slate-800/55 text-slate-100 rounded-tl-xs border border-white/10 shadow-lg shadow-black/25'
        }`}
      >
        {/* Mobile Tap Menu Trigger */}
        {!msg.deletedForEveryone && (
          <button
            type="button"
            onClick={() => setShowMobileActions(!showMobileActions)}
            className="md:hidden absolute top-1.5 right-1.5 p-1 text-white/50 hover:text-white rounded-lg"
            aria-label="Message actions"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Forwarded Tag */}
        {msg.forwardFrom && !msg.deletedForEveryone && (
          <div className="flex items-center gap-1 text-[10px] text-gray-300/80 italic mb-1">
            <Forward className="w-3 h-3" />
            <span>Forwarded</span>
          </div>
        )}

        {/* Pinned Tag */}
        {msg.isPinned && !msg.deletedForEveryone && (
          <div className="flex items-center gap-1 text-[10px] text-amber-300 font-bold mb-1.5 pb-1 border-b border-white/10">
            <Pin className="w-3 h-3 fill-amber-400 text-amber-400" />
            <span>PINNED MESSAGE</span>
          </div>
        )}

        {/* Reply Quoted Box */}
        {msg.replyTo && !msg.deletedForEveryone && (
          <div className="mb-2 p-2 bg-black/25 rounded-xl border-l-4 border-cyan-400 text-xs">
            <span className="font-semibold text-cyan-300">
              {msg.replyTo.senderId?.displayName || 'User'}
            </span>
            <p className="truncate text-slate-300">{msg.replyTo.content || 'Attachment'}</p>
          </div>
        )}

        {/* Sender Display Name in Group Chat */}
        {isGroup && !isOwn && (
          <span className="text-[11px] font-bold text-cyan-400 block mb-1 pr-5">
            {msg.senderId?.displayName}
          </span>
        )}

        {/* Content or Inline Edit Mode */}
        {isEditing ? (
          <div className="flex items-center gap-2 my-1">
            <input
              type="text"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
              className="flex-1 bg-black/30 border border-white/20 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#00a884]"
              autoFocus
            />
            <button onClick={handleSaveEdit} className="p-1 text-emerald-300 hover:text-white cursor-pointer" title="Save">
              <Save className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setIsEditing(false)} className="p-1 text-gray-300 hover:text-white cursor-pointer" title="Cancel">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          msg.content && (
            <p className={`leading-relaxed break-words pr-4 md:pr-0 ${msg.deletedForEveryone ? 'italic text-gray-400 text-xs' : ''}`}>
              {msg.content}
            </p>
          )
        )}

        {/* Attachments */}
        {!msg.deletedForEveryone &&
          msg.attachments?.map((att, i) => (
            <div key={i} className="my-1.5 rounded-xl overflow-hidden group/att relative">
              {att.isUploading && (
                <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs z-10 flex items-center justify-center gap-2 text-xs font-semibold text-cyan-300">
                  <span className="w-4 h-4 border-2 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin" />
                  <span>Uploading...</span>
                </div>
              )}
              {att.type === 'image' || att.mimeType?.startsWith('image/') ? (
                <div
                  onClick={() => onOpenMedia(att)}
                  className="cursor-pointer overflow-hidden rounded-xl relative group/img"
                >
                  <img
                    src={att.url}
                    alt="Media"
                    className="max-h-72 w-auto object-cover rounded-xl transition-transform duration-300 group-hover/img:scale-[1.02]"
                  />
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center">
                    <Maximize2 className="w-6 h-6 text-white drop-shadow" />
                  </div>
                </div>
              ) : att.type === 'video' || att.mimeType?.startsWith('video/') ? (
                <div className="relative rounded-xl overflow-hidden">
                  <video controls src={att.url} className="max-h-72 w-auto rounded-xl" />
                </div>
              ) : att.type === 'voice' || att.mimeType?.startsWith('audio/') ? (
                <div className="flex items-center gap-3 p-2 bg-black/25 rounded-xl">
                  <audio controls src={att.url} className="h-8 max-w-[240px]" />
                </div>
              ) : (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 p-2.5 bg-black/25 rounded-xl hover:bg-black/35 transition text-xs font-medium"
                >
                  <FileText className="w-4 h-4 text-[#00a884]" />
                  <span className="truncate">{att.fileName || 'Download Attachment'}</span>
                  <Download className="w-3.5 h-3.5 text-[#8696a0] ml-auto" />
                </a>
              )}
            </div>
          ))}

        {/* Timestamp, Edited Flag & Receipts */}
        <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] text-gray-300/80">
          {msg.isEdited && !msg.deletedForEveryone && <span className="italic opacity-75">edited</span>}
          <span>{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          {isOwn && (
            <span>
              {msg.deliveryStatus === 'failed' ? (
                <button
                  type="button"
                  onClick={() => onRetry && onRetry(msg)}
                  className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                  title="Failed to send — click to retry"
                >
                  <RotateCcw className="w-3 h-3" /> Retry
                </button>
              ) : msg.deliveryStatus === 'read' ? (
                <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
              ) : msg.deliveryStatus === 'delivered' ? (
                <CheckCheck className="w-3.5 h-3.5 text-gray-300" />
              ) : (
                <Check className="w-3.5 h-3.5 text-gray-300" />
              )}
            </span>
          )}
        </div>

        {/* Reactions Row with Count and Click Toggle */}
        {Object.keys(groupedReactions).length > 0 && !msg.deletedForEveryone && (
          <div className={`flex flex-wrap gap-1 mt-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
            {Object.entries(groupedReactions).map(([emoji, data]) => (
              <button
                key={emoji}
                onClick={() => onReact(msg._id, emoji)}
                className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 border backdrop-blur-md transition-all cursor-pointer ${
                  data.userReacted
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white shadow-xs'
                    : 'bg-slate-900/50 hover:bg-slate-900/75 border-white/10 text-slate-200'
                }`}
                title={`${data.count} reaction${data.count > 1 ? 's' : ''}`}
              >
                <span>{emoji}</span>
                {data.count > 1 && <span className="text-[10px] font-bold text-slate-300">{data.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
