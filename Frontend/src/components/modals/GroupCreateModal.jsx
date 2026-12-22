import React, { useState } from 'react';
import { Users, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api.js';
import { soundEffects } from '../../utils/soundEffects.js';
import { triggerConfetti } from '../../utils/confetti.js';

export const GroupCreateModal = ({ isOpen, onClose, onGroupCreated }) => {
  const [groupName, setGroupName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [isCreating, setIsCreating] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (q) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await api.get(`/users/search?q=${encodeURIComponent(q)}`);
      setSearchResults(res.data.users);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreate = async () => {
    if (!groupName.trim() || selectedMembers.length === 0) {
      toast.error('Provide group name and at least one member');
      return;
    }

    setIsCreating(true);
    try {
      const res = await api.post('/conversations/group', {
        name: groupName.trim(),
        memberIds: selectedMembers.map((m) => m._id),
      });
      setGroupName('');
      setSearchQuery('');
      setSearchResults([]);
      setSelectedMembers([]);
      soundEffects.playSend();
      triggerConfetti(0.5, 0.4);
      toast.success('Group created successfully!');
      onGroupCreated(res.data.conversation);
      onClose();
    } catch {
      toast.error('Failed to create group');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="glass-modal rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-6 animate-pop-in">
        <div className="flex justify-between items-center mb-5">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <h3 className="text-lg font-bold text-white">Create New Group</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs uppercase text-slate-400 font-semibold mb-1.5">Group Name</label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Design & Engineering"
              className="w-full px-4 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs uppercase text-slate-400 font-semibold mb-1.5">Search Members</label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search by username or name..."
              className="w-full px-4 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
            />

            <div className="mt-2 max-h-36 overflow-y-auto space-y-1">
              {searchResults.map((u) => {
                const isSelected = selectedMembers.some((m) => m._id === u._id);
                return (
                  <div
                    key={u._id}
                    onClick={() => {
                      soundEffects.playClick();
                      if (isSelected) {
                        setSelectedMembers(selectedMembers.filter((m) => m._id !== u._id));
                      } else {
                        setSelectedMembers([...selectedMembers, u]);
                      }
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer text-xs transition ${
                      isSelected ? 'bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-400/30' : 'hover:bg-white/5 text-slate-200'
                    }`}
                  >
                    <span>{u.displayName} (@{u.username})</span>
                    {isSelected && <Check className="w-4 h-4 text-cyan-400" />}
                  </div>
                );
              })}
            </div>
          </div>

          {selectedMembers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selectedMembers.map((m) => (
                <span
                  key={m._id}
                  className="px-2.5 py-1 bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 rounded-full text-xs font-semibold flex items-center gap-1.5"
                >
                  {m.displayName}
                  <X
                    className="w-3.5 h-3.5 cursor-pointer hover:text-white"
                    onClick={() => setSelectedMembers(selectedMembers.filter((x) => x._id !== m._id))}
                  />
                </span>
              ))}
            </div>
          )}

          <button
            onClick={handleCreate}
            disabled={isCreating}
            className="w-full py-3.5 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 cursor-pointer mt-3"
          >
            {isCreating ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      </div>
    </div>
  );
};
