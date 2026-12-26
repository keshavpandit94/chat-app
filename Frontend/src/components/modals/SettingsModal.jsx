import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Settings, X, Camera, Zap, Gem, KeyRound, MonitorSmartphone, Trash2, AlertTriangle, ShieldCheck, ShieldAlert, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api.js';
import { soundEffects } from '../../utils/soundEffects.js';
import { triggerConfetti } from '../../utils/confetti.js';

export const SettingsModal = ({ isOpen, onClose, user, onUpdateUser, onAccountDeleted, onLogout }) => {
  const [settingsTab, setSettingsTab] = useState('profile');
  const [editDisplayName, setEditDisplayName] = useState(user?.displayName || '');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [activeSessions, setActiveSessions] = useState([]);
  const [regeneratedKey, setRegeneratedKey] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [totpSetup, setTotpSetup] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [disable2faPassword, setDisable2faPassword] = useState('');
  const avatarInputRef = useRef(null);

  useEffect(() => {
    if (user) {
      setEditDisplayName(user.displayName || '');
      setEditBio(user.bio || '');
    }
  }, [user]);

  useEffect(() => {
    if (isOpen) {
      api
        .get('/auth/sessions')
        .then((res) => setActiveSessions(res.data.sessions || []))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRevokeSession = async (sessionId) => {
    soundEffects.playClick();
    try {
      await api.delete(`/auth/sessions/${sessionId}`);
      setActiveSessions((prev) => prev.filter((s) => s._id !== sessionId));
      toast.success('Device session revoked');
    } catch {
      toast.error('Failed to revoke session');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="glass-modal rounded-3xl w-full max-w-xl h-[90dvh] max-h-[640px] flex flex-col shadow-2xl border border-white/10 overflow-hidden animate-pop-in">
        <div className="flex justify-between items-center px-4 sm:px-6 py-4 border-b border-white/10 bg-slate-900/40">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">Settings & Privacy Center</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex overflow-x-auto border-b border-white/10 px-4 sm:px-6 gap-5 sm:gap-6 bg-slate-900/20 text-xs font-semibold shrink-0">
          {[
            { id: 'profile', label: 'Profile' },
            { id: 'privacy', label: 'Privacy' },
            { id: 'media', label: 'Media Quality' },
            { id: 'security', label: 'Security & Devices' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                soundEffects.playClick();
                setSettingsTab(tab.id);
              }}
              className={`py-3 transition border-b-2 cursor-pointer whitespace-nowrap ${
                settingsTab === tab.id
                  ? 'border-cyan-400 text-cyan-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 text-sm">
          {settingsTab === 'profile' && (
            <div className="space-y-5">
              <div className="flex items-center gap-5">
                <div className="relative group cursor-pointer" onClick={() => avatarInputRef.current?.click()}>
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#1f2c34] to-[#2a3942] border border-white/10 flex items-center justify-center font-bold text-2xl text-white shadow-xl overflow-hidden">
                    {user?.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      user?.displayName?.[0]?.toUpperCase()
                    )}
                  </div>
                  <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Camera className="w-6 h-6" />
                  </div>
                  <input
                    type="file"
                    ref={avatarInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setAvatarUploading(true);
                      try {
                        const formData = new FormData();
                        formData.append('file', file);
                        const uploadRes = await api.post('/media/upload', formData);
                        const avatarUrl = uploadRes.data.file.url;
                        const profileRes = await api.patch('/users/profile', { avatarUrl });
                        onUpdateUser(profileRes.data.user);
                        soundEffects.playSend();
                        toast.success('Avatar updated successfully!');
                      } catch {
                        toast.error('Failed to update avatar');
                      } finally {
                        setAvatarUploading(false);
                      }
                    }}
                  />
                </div>

                <div>
                  <h4 className="font-bold text-white text-base">{user?.displayName}</h4>
                  <p className="text-xs text-[#8696a0]">@{user?.username}</p>
                  {avatarUploading && <p className="text-xs text-[#00a884] mt-1 animate-pulse">Uploading new avatar...</p>}
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-[#8696a0] font-semibold mb-1.5">Display Name</label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[#202c33]/70 border border-white/10 rounded-xl text-sm text-gray-100 focus:outline-none focus:border-[#00a884]"
                />
              </div>

              <div>
                <label className="block text-xs uppercase text-[#8696a0] font-semibold mb-1.5">Bio / Status</label>
                <textarea
                  rows="3"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[#202c33]/70 border border-white/10 rounded-xl text-sm text-gray-100 focus:outline-none focus:border-[#00a884]"
                />
              </div>

              <button
                onClick={async () => {
                  try {
                    const res = await api.patch('/users/profile', {
                      displayName: editDisplayName,
                      bio: editBio,
                    });
                    onUpdateUser(res.data.user);
                    soundEffects.playSend();
                    toast.success('Profile updated!');
                  } catch {
                    toast.error('Could not update profile');
                  }
                }}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/20 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          )}

          {settingsTab === 'privacy' && (
            <div className="space-y-4">
              <div className="p-4 bg-[#202c33]/50 rounded-2xl border border-white/5 flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-white text-sm">Read Receipts (Blue Ticks)</h4>
                  <p className="text-xs text-[#8696a0] mt-0.5">Let contacts know when you've read their messages</p>
                </div>
                <input
                  type="checkbox"
                  defaultChecked={user?.settings?.readReceiptsEnabled ?? true}
                  onChange={async (e) => {
                    const res = await api.patch('/users/profile', {
                      settings: { readReceiptsEnabled: e.target.checked },
                    });
                    onUpdateUser(res.data.user);
                    soundEffects.playClick();
                    toast.success('Read receipts updated');
                  }}
                  className="w-5 h-5 accent-[#00a884] cursor-pointer shrink-0"
                />
              </div>

              <div className="p-4 bg-[#202c33]/50 rounded-2xl border border-white/5 flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-white text-sm">Online Status Visibility</h4>
                  <p className="text-xs text-[#8696a0] mt-0.5">Show active indicator when you are online</p>
                </div>
                <select
                  defaultValue={user?.settings?.onlineStatusVisibility || 'everyone'}
                  onChange={async (e) => {
                    const res = await api.patch('/users/profile', {
                      settings: { onlineStatusVisibility: e.target.value },
                    });
                    onUpdateUser(res.data.user);
                    soundEffects.playClick();
                    toast.success('Online status visibility updated');
                  }}
                  className="bg-[#111b21] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"
                >
                  <option value="everyone">Everyone</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>
            </div>
          )}

          {settingsTab === 'media' && (
            <div className="space-y-4">
              <div className="p-4 bg-[#202c33]/50 rounded-2xl border border-white/5">
                <h4 className="font-semibold text-white text-sm mb-1">Default Media Upload Quality</h4>
                <p className="text-xs text-[#8696a0] mb-3 leading-relaxed">
                  Choose how images and videos are transmitted across the real-time pipeline.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={async () => {
                      const res = await api.patch('/users/profile', {
                        settings: { mediaUploadQuality: 'compressed' },
                      });
                      onUpdateUser(res.data.user);
                      soundEffects.playClick();
                      toast.success('Auto-compress enabled');
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition ${
                      user?.settings?.mediaUploadQuality !== 'original'
                        ? 'border-cyan-400 bg-cyan-500/15'
                        : 'border-white/10 bg-slate-900/50'
                    }`}
                  >
                    <Zap className="w-5 h-5 text-cyan-400 mb-1" />
                    <h5 className="font-semibold text-xs text-white">Auto Compress (Default)</h5>
                    <p className="text-[11px] text-[#8696a0] mt-1">
                      Reduces large MB sizes into lightweight WebP/JPEG for fast sending.
                    </p>
                  </div>

                  <div
                    onClick={async () => {
                      const res = await api.patch('/users/profile', {
                        settings: { mediaUploadQuality: 'original' },
                      });
                      onUpdateUser(res.data.user);
                      soundEffects.playClick();
                      toast.success('Original Quality enabled');
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition ${
                      user?.settings?.mediaUploadQuality === 'original'
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-white/5 bg-[#111b21]'
                    }`}
                  >
                    <Gem className="w-5 h-5 text-blue-400 mb-1" />
                    <h5 className="font-semibold text-xs text-white">Original Quality (HD)</h5>
                    <p className="text-[11px] text-[#8696a0] mt-1">
                      Sends full MB and 100% original quality natively as image/video (not converted to doc).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'security' && (
            <div className="space-y-4">
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
                <div className="flex items-center gap-2 mb-2 font-semibold text-amber-300">
                  <KeyRound className="w-5 h-5" />
                  <span>Regenerate Emergency Recovery Key</span>
                </div>
                <p className="text-xs text-amber-200/80 mb-3 leading-relaxed">
                  Zero-email architecture: this key is the sole mechanism to reset your password if forgotten.
                </p>
                <button
                  onClick={async () => {
                    try {
                      const res = await api.post('/users/regenerate-recovery-key');
                      setRegeneratedKey(res.data.recoveryKey);
                      soundEffects.playReceive();
                      triggerConfetti(0.5, 0.5);
                      toast.success('New Recovery Key generated!');
                    } catch {
                      toast.error('Failed to regenerate key');
                    }
                  }}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-gray-950 font-semibold rounded-xl text-xs transition cursor-pointer"
                >
                  Generate New Key
                </button>

                {regeneratedKey && (
                  <div className="mt-3 p-3 bg-black/40 rounded-xl border border-white/10 flex items-center justify-between font-mono text-xs text-[#00a884]">
                    <span className="select-all break-all">{regeneratedKey}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(regeneratedKey);
                        toast.success('Copied to clipboard!');
                      }}
                      className="ml-2 text-white hover:text-[#00a884] cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                )}
              </div>

              {/* Active Device Sessions */}
              <div className="p-4 bg-[#202c33]/50 rounded-2xl border border-white/5">
                <div className="flex items-center gap-2 mb-3 font-semibold text-white">
                  <MonitorSmartphone className="w-4 h-4 text-[#00a884]" />
                  <span>Active Device Sessions ({activeSessions.length})</span>
                </div>
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {activeSessions.length === 0 ? (
                    <p className="text-xs text-[#8696a0]">No active session metadata available.</p>
                  ) : (
                    activeSessions.map((sess) => (
                      <div
                        key={sess._id}
                        className="flex items-center justify-between p-2.5 bg-[#111b21] rounded-xl border border-white/5 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-semibold text-gray-200 truncate">
                            {sess.deviceInfo || sess.userAgent || 'Browser Session'}
                          </p>
                          <p className="text-[10px] text-[#8696a0]">
                            IP: {sess.ipAddress || 'Local'} • {new Date(sess.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRevokeSession(sess._id)}
                          className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition cursor-pointer shrink-0"
                          title="Revoke Session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Two-Factor Authentication (Authenticator App — Zero-Email) */}
              <div className="p-4 bg-[#202c33] rounded-2xl border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-cyan-400">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Authenticator 2FA</span>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      user?.isTwoFactorEnabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {user?.isTwoFactorEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>

                {!user?.isTwoFactorEnabled ? (
                  !totpSetup ? (
                    <button
                      onClick={async () => {
                        try {
                          const { data } = await api.post('/auth/2fa/setup');
                          setTotpSetup(data);
                        } catch (err) {
                          toast.error(err.response?.data?.message || 'Failed to start 2FA setup');
                        }
                      }}
                      className="px-4 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-semibold rounded-xl text-xs transition cursor-pointer"
                    >
                      Enable Authenticator 2FA
                    </button>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <p className="text-slate-300">
                        Add this secret key to Google Authenticator / Authy:
                      </p>
                      <div className="p-2.5 bg-[#111b21] rounded-xl font-mono text-cyan-300 select-all break-all border border-cyan-500/20">
                        {totpSetup.secret}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          placeholder="6-digit code"
                          className="flex-1 px-3 py-2 bg-[#111b21] border border-white/10 rounded-xl text-white font-mono"
                        />
                        <button
                          onClick={async () => {
                            try {
                              const { data } = await api.post('/auth/2fa/verify', { code: totpCode });
                              onUpdateUser(data.user);
                              setTotpSetup(null);
                              setTotpCode('');
                              toast.success('2FA enabled!');
                            } catch (err) {
                              toast.error(err.response?.data?.message || 'Invalid code');
                            }
                          }}
                          className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold rounded-xl cursor-pointer"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={disable2faPassword}
                      onChange={(e) => setDisable2faPassword(e.target.value)}
                      placeholder="Password to disable 2FA"
                      className="flex-1 px-3 py-2 bg-[#111b21] border border-white/10 rounded-xl text-xs text-white"
                    />
                    <button
                      onClick={async () => {
                        try {
                          const { data } = await api.post('/auth/2fa/disable', {
                            password: disable2faPassword,
                          });
                          onUpdateUser(data.user);
                          setDisable2faPassword('');
                          toast.success('2FA disabled');
                        } catch (err) {
                          toast.error(err.response?.data?.message || 'Failed to disable 2FA');
                        }
                      }}
                      className="px-3 py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Disable
                    </button>
                  </div>
                )}
              </div>

              {user?.role === 'admin' && (
                <Link
                  to="/admin"
                  onClick={onClose}
                  className="flex items-center justify-between p-4 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 rounded-2xl text-cyan-200 text-xs font-semibold transition"
                >
                  <span className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-cyan-400" /> Open Admin Moderation Dashboard
                  </span>
                  <span>→</span>
                </Link>
              )}

              {onLogout && (
                <button
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 p-3.5 bg-slate-800/80 hover:bg-red-500/20 border border-white/10 hover:border-red-400/30 rounded-2xl text-red-300 text-xs font-semibold transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" /> Sign Out of This Device
                </button>
              )}

              {/* Danger Zone: Delete Account Permanently */}
              <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl">
                <div className="flex items-center gap-2 mb-1.5 font-semibold text-red-400">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Danger Zone — Delete Account</span>
                </div>
                <p className="text-xs text-red-200/75 mb-3 leading-relaxed">
                  Permanently delete your PravahChat account, profile, sessions, and group memberships. This action cannot be undone.
                </p>

                {!showDeleteConfirm ? (
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-4 py-2 bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white font-semibold rounded-xl text-xs transition cursor-pointer"
                  >
                    Delete My Account
                  </button>
                ) : (
                  <div className="space-y-2.5 pt-1 animate-pop-in">
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Confirm your password to delete account"
                      className="w-full px-3 py-2 bg-[#111b21] border border-red-500/30 rounded-xl text-xs text-white focus:outline-none focus:border-red-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        disabled={isDeletingAccount || !deletePassword}
                        onClick={async () => {
                          setIsDeletingAccount(true);
                          try {
                            await api.delete('/users/account', { data: { password: deletePassword } });
                            toast.success('Account permanently deleted');
                            onClose();
                            onAccountDeleted?.();
                          } catch (err) {
                            toast.error(err.response?.data?.message || 'Failed to delete account');
                          } finally {
                            setIsDeletingAccount(false);
                          }
                        }}
                        className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold rounded-xl text-xs transition cursor-pointer"
                      >
                        {isDeletingAccount ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                      <button
                        onClick={() => {
                          setShowDeleteConfirm(false);
                          setDeletePassword('');
                        }}
                        className="px-3 py-2 bg-[#202c33] text-gray-300 hover:text-white rounded-xl text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
