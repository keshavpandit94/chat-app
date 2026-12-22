import React from 'react';
import { Forward, Users, X } from 'lucide-react';

export const ForwardModal = ({ message, conversations, currentUserId, onForward, onClose }) => {
  if (!message) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="glass-modal rounded-3xl w-full max-w-md max-h-[85dvh] flex flex-col p-6 animate-pop-in">
        <div className="flex justify-between items-center mb-4 shrink-0">
          <div className="flex items-center gap-2">
            <Forward className="w-5 h-5 text-cyan-400" />
            <h3 className="text-lg font-bold text-white">Forward Message</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 glass-card rounded-xl text-xs text-slate-300 mb-4 truncate shrink-0">
          {message.content || `[${message.type || 'Media'} Attachment]`}
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5">
          {conversations.map((conv) => {
            const isGroup = conv.type === 'group';
            const partner = !isGroup ? conv.participants?.find((p) => p._id !== currentUserId) : null;
            const title = isGroup ? conv.groupMeta?.name : partner?.displayName || 'User';

            return (
              <button
                key={conv._id}
                onClick={() => onForward(conv._id)}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/10 transition text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-700 border border-white/10 flex items-center justify-center font-bold text-white shrink-0">
                  {isGroup ? <Users className="w-4 h-4 text-cyan-400" /> : title[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{title}</p>
                  <p className="text-[11px] text-slate-400">{isGroup ? 'Group Chat' : `@${partner?.username || ''}`}</p>
                </div>
                <Forward className="w-4 h-4 text-cyan-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
