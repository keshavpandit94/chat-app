import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Users,
  Camera,
  Save,
  Edit3,
  Phone,
  VideoIcon,
  Volume2,
  VolumeX,
  AtSign,
  UserCheck,
  ShieldCheck,
  Crown,
  Link2,
  Copy,
  RefreshCw,
  Trash2,
  Ban,
  LogOut,
  Flag,
  UserPlus,
  MoreVertical,
  UserMinus,
  UserX,
  Video,
  FileText,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api.js';
import { soundEffects } from '../../utils/soundEffects.js';
import { triggerConfetti } from '../../utils/confetti.js';

export const ProfileDetailsDrawer = ({
  isOpen,
  onClose,
  activeConv,
  otherParticipant,
  isOtherUserOnline,
  currentUser,
  onlineUsers,
  conversationMedia,
  isGroupAdmin,
  isUserBlocked,
  onRefreshConversations,
  onToggleBlock,
  onClearHistory,
  onDeleteConversation,
  onLeaveGroup,
  onOpenReport,
  onOpenAddMembers,
  onOpenMedia,
  onStartCall,
}) => {
  const [detailsTab, setDetailsTab] = useState('overview');
  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [groupAvatarUploading, setGroupAvatarUploading] = useState(false);
  const [activeMemberActionId, setActiveMemberActionId] = useState(null);
  const groupAvatarInputRef = useRef(null);

  useEffect(() => {
    if (activeConv?.type === 'group') {
      setEditGroupName(activeConv.groupMeta?.name || '');
      setEditGroupDesc(activeConv.groupMeta?.description || '');
    }
    setIsEditingGroup(false);
    setActiveMemberActionId(null);
  }, [activeConv?._id, activeConv?.type, activeConv?.groupMeta?.name, activeConv?.groupMeta?.description]);

  if (!isOpen || !activeConv) return null;

  const handleSaveGroupInfo = async () => {
    soundEffects.playClick();
    try {
      await api.patch(`/conversations/${activeConv._id}/group`, {
        name: editGroupName,
        description: editGroupDesc,
      });
      await onRefreshConversations();
      setIsEditingGroup(false);
      toast.success('Group information updated!');
    } catch {
      toast.error('Failed to update group info');
    }
  };

  const handleTogglePermission = async (permKey, currentVal) => {
    soundEffects.playClick();
    try {
      await api.patch(`/conversations/${activeConv._id}/group`, {
        permissions: { [permKey]: !currentVal },
      });
      await onRefreshConversations();
      toast.success('Group permissions updated');
    } catch {
      toast.error('Only admins can update permissions');
    }
  };

  const handleRegenerateInvite = async () => {
    soundEffects.playClick();
    try {
      await api.post(`/conversations/${activeConv._id}/invite/regenerate`);
      await onRefreshConversations();
      toast.success('Invite link regenerated (old link revoked)');
    } catch {
      toast.error('Failed to regenerate invite link');
    }
  };

  const handleUpdateMemberRole = async (targetUserId, newRole) => {
    soundEffects.playClick();
    try {
      await api.patch(`/conversations/${activeConv._id}/members/${targetUserId}/role`, { role: newRole });
      await onRefreshConversations();
      setActiveMemberActionId(null);
      toast.success(`Role updated to ${newRole}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update role');
    }
  };

  const handleRemoveMember = async (targetUserId) => {
    soundEffects.playRecordStop();
    try {
      await api.delete(`/conversations/${activeConv._id}/members/${targetUserId}`);
      await onRefreshConversations();
      setActiveMemberActionId(null);
      toast.success('Member removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove member');
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[400px] lg:w-[420px] h-[100dvh] glass-panel border-l border-white/10 z-40 flex flex-col shadow-2xl animate-pop-in">
      {/* Drawer Header */}
      <div className="h-16 px-6 border-b border-white/5 flex items-center justify-between shrink-0 glass-panel">
        <h3 className="font-bold text-white text-base">
          {activeConv.type === 'group' ? 'Group Details' : 'Contact Information'}
        </h3>
        <button
          onClick={onClose}
          className="p-2 text-[#94a3b8] hover:text-white rounded-xl hover:bg-slate-800/60 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Drawer Tab Navigation */}
      <div className="flex border-b border-white/5 px-6 gap-6 text-xs font-semibold glass-panel/40 shrink-0">
        <button
          onClick={() => setDetailsTab('overview')}
          className={`py-3 transition border-b-2 cursor-pointer ${
            detailsTab === 'overview'
              ? 'border-[#22d3ee] text-[#22d3ee]'
              : 'border-transparent text-[#94a3b8] hover:text-gray-300'
          }`}
        >
          Overview
        </button>
        {activeConv.type === 'group' && (
          <button
            onClick={() => setDetailsTab('members')}
            className={`py-3 transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
              detailsTab === 'members'
                ? 'border-[#22d3ee] text-[#22d3ee]'
                : 'border-transparent text-[#94a3b8] hover:text-gray-300'
            }`}
          >
            <span>Members</span>
            <span className="px-1.5 py-0.2 bg-slate-800/60 rounded-full text-[10px] text-[#22d3ee]">
              {activeConv.participants?.length || 0}
            </span>
          </button>
        )}
        <button
          onClick={() => setDetailsTab('media')}
          className={`py-3 transition border-b-2 cursor-pointer flex items-center gap-1.5 ${
            detailsTab === 'media'
              ? 'border-[#22d3ee] text-[#22d3ee]'
              : 'border-transparent text-[#94a3b8] hover:text-gray-300'
          }`}
        >
          <span>Shared Media</span>
          <span className="px-1.5 py-0.2 bg-slate-800/60 rounded-full text-[10px] text-gray-400">
            {conversationMedia.length}
          </span>
        </button>
      </div>

      {/* Drawer Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {detailsTab === 'overview' && (
          <>
            {/* Avatar & Main Card */}
            <div className="flex flex-col items-center text-center">
              <div className="relative group/avatar mb-4">
                <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#1f2c34] to-[#2a3942] border-2 border-white/10 flex items-center justify-center font-bold text-3xl text-white shadow-2xl overflow-hidden">
                  {activeConv.type === 'group' ? (
                    activeConv.groupMeta?.avatarUrl ? (
                      <img src={activeConv.groupMeta.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Users className="w-12 h-12 text-[#22d3ee]" />
                    )
                  ) : otherParticipant?.avatarUrl ? (
                    <img src={otherParticipant.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    otherParticipant?.displayName?.[0]?.toUpperCase()
                  )}
                </div>
                {activeConv.type === 'group' && isGroupAdmin && (
                  <div
                    onClick={() => groupAvatarInputRef.current?.click()}
                    className="absolute inset-0 bg-black/50 rounded-3xl opacity-0 group-hover/avatar:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
                    title="Upload Group Icon"
                  >
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <input
                  type="file"
                  ref={groupAvatarInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setGroupAvatarUploading(true);
                    try {
                      const formData = new FormData();
                      formData.append('file', file);
                      const uploadRes = await api.post('/media/upload', formData);
                      await api.patch(`/conversations/${activeConv._id}/group`, {
                        avatarUrl: uploadRes.data.file.url,
                      });
                      await onRefreshConversations();
                      soundEffects.playSend();
                      toast.success('Group icon updated!');
                    } catch {
                      toast.error('Failed to update group icon');
                    } finally {
                      setGroupAvatarUploading(false);
                    }
                  }}
                />
              </div>

              {groupAvatarUploading && <p className="text-xs text-[#22d3ee] mb-2 animate-pulse">Uploading group icon...</p>}

              {isEditingGroup ? (
                <div className="w-full space-y-3 mb-2 animate-pop-in">
                  <input
                    type="text"
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800/60 border border-white/10 rounded-xl text-center text-sm font-bold text-white focus:outline-none focus:border-[#22d3ee]"
                    placeholder="Group Name"
                  />
                  <textarea
                    rows="2"
                    value={editGroupDesc}
                    onChange={(e) => setEditGroupDesc(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800/60 border border-white/10 rounded-xl text-center text-xs text-gray-300 focus:outline-none focus:border-[#22d3ee]"
                    placeholder="Group Description"
                  />
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={handleSaveGroupInfo}
                      className="px-3 py-1.5 bg-[#22d3ee] hover:bg-[#008f6f] text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Save
                    </button>
                    <button
                      onClick={() => setIsEditingGroup(false)}
                      className="px-3 py-1.5 bg-slate-800/60 text-gray-300 hover:text-white text-xs rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2">
                    <h4 className="text-xl font-bold text-white tracking-tight">
                      {activeConv.type === 'group' ? activeConv.groupMeta?.name : otherParticipant?.displayName}
                    </h4>
                    {activeConv.type === 'group' && isGroupAdmin && (
                      <button
                        onClick={() => setIsEditingGroup(true)}
                        className="p-1 text-[#94a3b8] hover:text-[#22d3ee] transition cursor-pointer"
                        title="Edit Group Info"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#94a3b8] mt-0.5">
                    {activeConv.type === 'group'
                      ? activeConv.groupMeta?.description || 'No description provided.'
                      : `@${otherParticipant?.username}`}
                  </p>
                </>
              )}

              {activeConv.type !== 'group' && (
                <div className="mt-2">
                  {isOtherUserOnline ? (
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" /> Online Now
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-xs text-[#94a3b8] bg-slate-800/60">Offline</span>
                  )}
                </div>
              )}
            </div>

            {/* Quick Action Dock */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <button
                onClick={() => onStartCall?.('audio')}
                className="p-3 bg-slate-800/60 hover:bg-white/10 rounded-2xl transition flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <Phone className="w-5 h-5 text-[#22d3ee]" />
                <span className="text-gray-200 font-medium">Audio</span>
              </button>
              <button
                onClick={() => onStartCall?.('video')}
                className="p-3 bg-slate-800/60 hover:bg-white/10 rounded-2xl transition flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <VideoIcon className="w-5 h-5 text-[#22d3ee]" />
                <span className="text-gray-200 font-medium">Video</span>
              </button>
              <button
                onClick={async () => {
                  try {
                    const res = await api.patch(`/conversations/${activeConv._id}/mute`);
                    await onRefreshConversations();
                    toast.success(res.data.isMuted ? 'Chat muted' : 'Chat unmuted');
                  } catch {
                    toast.error('Failed to toggle mute');
                  }
                }}
                className="p-3 bg-slate-800/60 hover:bg-white/10 rounded-2xl transition flex flex-col items-center gap-1.5 cursor-pointer"
              >
                {activeConv.isMuted ? (
                  <Volume2 className="w-5 h-5 text-amber-400" />
                ) : (
                  <VolumeX className="w-5 h-5 text-[#94a3b8]" />
                )}
                <span className="text-gray-200 font-medium">{activeConv.isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
            </div>

            {/* Info & Details Cards */}
            <div className="space-y-3 glass-card rounded-2xl p-4 border border-white/5 text-xs">
              {activeConv.type === 'direct' ? (
                <>
                  <div className="flex items-center gap-3 py-1">
                    <AtSign className="w-4 h-4 text-[#22d3ee] shrink-0" />
                    <div>
                      <span className="text-[#94a3b8] block text-[10px] uppercase font-semibold">Username</span>
                      <span className="text-gray-200 font-mono">@{otherParticipant?.username}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 py-1">
                    <UserCheck className="w-4 h-4 text-[#22d3ee] shrink-0" />
                    <div>
                      <span className="text-[#94a3b8] block text-[10px] uppercase font-semibold">About / Bio</span>
                      <span className="text-gray-200">{otherParticipant?.bio || 'Hey there! I am using Karya Chat App.'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 py-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <span className="text-emerald-400 font-semibold block">Encrypted Messaging</span>
                      <span className="text-[#94a3b8] text-[11px]">Protected with Argon2id & verified token rotation.</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3 py-1">
                    <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <span className="text-[#94a3b8] block text-[10px] uppercase font-semibold">Group Created</span>
                      <span className="text-gray-200">
                        {new Date(activeConv.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-1 border-t border-white/5 pt-2">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-[#22d3ee]" />
                      <span className="text-gray-200 font-medium">Invite Link</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isGroupAdmin && (
                        <button
                          onClick={handleRegenerateInvite}
                          className="p-1.5 glass-panel hover:bg-slate-800/60 text-amber-400 rounded-lg transition cursor-pointer"
                          title="Revoke & Regenerate Invite Link"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const code = activeConv.groupMeta?.inviteCode || 'sample-invite';
                          navigator.clipboard.writeText(`${window.location.origin}/join/${code}`);
                          soundEffects.playClick();
                          triggerConfetti(0.5, 0.5);
                          toast.success('Invite link copied to clipboard!');
                        }}
                        className="px-2.5 py-1 glass-panel hover:bg-slate-800/60 text-[#22d3ee] rounded-lg transition flex items-center gap-1 font-semibold cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>

                  {/* Admin Group Permissions Controls */}
                  {isGroupAdmin && (
                    <div className="border-t border-white/5 pt-3 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold text-[#94a3b8]">
                        <Lock className="w-3 h-3 text-[#22d3ee]" />
                        <span>Admin Group Permissions</span>
                      </div>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-gray-300">Members can send messages</span>
                        <input
                          type="checkbox"
                          checked={activeConv.groupMeta?.permissions?.membersCanSendMessages ?? true}
                          onChange={() =>
                            handleTogglePermission(
                              'membersCanSendMessages',
                              activeConv.groupMeta?.permissions?.membersCanSendMessages ?? true
                            )
                          }
                          className="w-4 h-4 accent-[#22d3ee] cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-gray-300">Members can add others</span>
                        <input
                          type="checkbox"
                          checked={activeConv.groupMeta?.permissions?.membersCanAddOthers ?? true}
                          onChange={() =>
                            handleTogglePermission(
                              'membersCanAddOthers',
                              activeConv.groupMeta?.permissions?.membersCanAddOthers ?? true
                            )
                          }
                          className="w-4 h-4 accent-[#22d3ee] cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Management, Safety, Block, and Delete Actions */}
            <div className="space-y-2 pt-2 border-t border-white/5 text-xs font-semibold">
              <button
                onClick={onClearHistory}
                className="w-full p-3 glass-card hover:bg-slate-800/60 text-gray-200 rounded-xl transition flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-gray-400" />
                <span>Clear Chat History</span>
              </button>

              {activeConv.type === 'direct' ? (
                <button
                  onClick={onToggleBlock}
                  className="w-full p-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-xl transition flex items-center gap-2.5 cursor-pointer"
                >
                  <Ban className="w-4 h-4 text-amber-400" />
                  <span>{isUserBlocked ? 'Unblock User' : 'Block User'}</span>
                </button>
              ) : (
                <button
                  onClick={onLeaveGroup}
                  className="w-full p-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 rounded-xl transition flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-amber-400" />
                  <span>Leave Group</span>
                </button>
              )}

              <button
                onClick={onOpenReport}
                className="w-full p-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition flex items-center gap-2.5 cursor-pointer"
              >
                <Flag className="w-4 h-4 text-red-400" />
                <span>{activeConv.type === 'group' ? 'Report Group' : 'Report Contact'}</span>
              </button>

              {(activeConv.type === 'direct' || isGroupAdmin) && (
                <button
                  onClick={onDeleteConversation}
                  className="w-full p-3 bg-red-600/10 hover:bg-red-600/20 text-red-500 rounded-xl transition flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-red-500" />
                  <span>{activeConv.type === 'group' ? 'Delete Group Permanently' : 'Delete Chat'}</span>
                </button>
              )}
            </div>
          </>
        )}

        {/* Members Tab */}
        {detailsTab === 'members' && activeConv.type === 'group' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs uppercase font-bold text-[#94a3b8] tracking-wider">
                {activeConv.participants?.length || 0} Members
              </span>
              {isGroupAdmin && (
                <button
                  onClick={onOpenAddMembers}
                  className="px-2.5 py-1.5 bg-[#22d3ee] hover:bg-[#008f6f] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-[#22d3ee]/20 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Member</span>
                </button>
              )}
            </div>

            <div className="space-y-2">
              {activeConv.participants?.map((member) => {
                const memberIdStr = member._id;
                const isMemberAdmin = activeConv.groupMeta?.admins?.some(
                  (a) => (typeof a === 'object' ? a._id : a) === memberIdStr
                );
                const isSelf = memberIdStr === currentUser?._id;
                const isOnline = onlineUsers[memberIdStr]?.isOnline;

                return (
                  <div
                    key={memberIdStr}
                    className="flex items-center justify-between p-2.5 glass-card rounded-2xl border border-white/5 relative"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#1f2c34] to-[#2a3942] border border-white/10 flex items-center justify-center font-bold text-gray-200">
                          {member.avatarUrl ? (
                            <img src={member.avatarUrl} alt="" className="w-full h-full rounded-xl object-cover" />
                          ) : (
                            member.displayName?.[0]?.toUpperCase()
                          )}
                        </div>
                        {isOnline && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-[#111b21] rounded-full" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">
                            {member.displayName} {isSelf && '(You)'}
                          </span>
                          {isMemberAdmin && (
                            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30">
                              <Crown className="w-3 h-3 text-amber-400" />
                              <span>Admin</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#94a3b8] block truncate">@{member.username}</span>
                      </div>
                    </div>

                    {isGroupAdmin && !isSelf && (
                      <div className="relative">
                        <button
                          onClick={() =>
                            setActiveMemberActionId(activeMemberActionId === memberIdStr ? null : memberIdStr)
                          }
                          className="p-1.5 text-[#94a3b8] hover:text-white rounded-lg hover:bg-slate-800/60 transition cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {activeMemberActionId === memberIdStr && (
                          <div className="absolute right-0 top-8 glass-panel border border-white/10 rounded-2xl p-1.5 shadow-2xl z-30 w-44 animate-pop-in space-y-1 text-xs">
                            {isMemberAdmin ? (
                              <button
                                onClick={() => handleUpdateMemberRole(memberIdStr, 'member')}
                                className="w-full p-2 text-left hover:bg-slate-800/60 text-gray-200 rounded-xl flex items-center gap-2 cursor-pointer"
                              >
                                <UserMinus className="w-4 h-4 text-amber-400" />
                                <span>Dismiss as Admin</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleUpdateMemberRole(memberIdStr, 'admin')}
                                className="w-full p-2 text-left hover:bg-slate-800/60 text-gray-200 rounded-xl flex items-center gap-2 cursor-pointer"
                              >
                                <Crown className="w-4 h-4 text-amber-400" />
                                <span>Make Group Admin</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleRemoveMember(memberIdStr)}
                              className="w-full p-2 text-left hover:bg-red-500/20 text-red-400 rounded-xl flex items-center gap-2 cursor-pointer"
                            >
                              <UserX className="w-4 h-4 text-red-400" />
                              <span>Remove from Group</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Shared Media Gallery Tab */}
        {detailsTab === 'media' && (
          <div className="space-y-3">
            <span className="text-xs uppercase font-bold text-[#94a3b8] tracking-wider block">
              Exchanged Media ({conversationMedia.length})
            </span>

            {conversationMedia.length === 0 ? (
              <p className="text-xs text-[#94a3b8] text-center py-8">No media shared in this chat yet</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {conversationMedia.map((att, idx) => (
                  <div
                    key={idx}
                    onClick={() => onOpenMedia(att)}
                    className="aspect-square bg-slate-800/60 rounded-xl overflow-hidden cursor-pointer relative group/gal border border-white/5"
                  >
                    {att.type === 'image' || att.mimeType?.startsWith('image/') ? (
                      <img src={att.url} alt="" className="w-full h-full object-cover group-hover/gal:scale-110 transition-transform" />
                    ) : att.type === 'video' || att.mimeType?.startsWith('video/') ? (
                      <div className="w-full h-full flex items-center justify-center bg-black/40">
                        <Video className="w-6 h-6 text-[#22d3ee]" />
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-black/30">
                        <FileText className="w-5 h-5 text-[#22d3ee] mb-1" />
                        <span className="text-[9px] text-gray-300 truncate w-full">{att.fileName || 'Document'}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
