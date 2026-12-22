import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, User, Check, Copy, ArrowRight, ShieldAlert, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { soundEffects } from '../utils/soundEffects.js';
import { triggerConfetti } from '../utils/confetti.js';

const resetSchema = z.object({
  identifier: z.string().min(1, 'Username or email required'),
  recoveryKey: z.string().min(10, 'Valid recovery key required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

export const ResetPasswordPage = () => {
  const [newIssuedKey, setNewIssuedKey] = useState(null);
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetSchema),
  });

  const onSubmit = async (values) => {
    soundEffects.playClick();
    try {
      const res = await api.post('/auth/reset-password-recovery', values);
      setNewIssuedKey(res.data.newRecoveryKey);
      soundEffects.playReceive();
      triggerConfetti(0.5, 0.4);
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Password reset failed');
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center aurora-bg p-4 sm:p-6 overflow-y-auto overflow-x-hidden select-none">
      <div className="absolute top-1/4 -left-20 w-72 sm:w-96 h-72 sm:h-96 bg-violet-500/20 rounded-full blur-3xl pointer-events-none animate-float" />
      <div className="absolute bottom-1/4 -right-20 w-72 sm:w-96 h-72 sm:h-96 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none animate-float" style={{ animationDelay: '2s' }} />

      <div className="relative w-full max-w-md glass-modal rounded-3xl p-6 sm:p-8 animate-pop-in my-auto">
        <div className="flex flex-col items-center mb-6">
          <div className="relative">
            <div className="w-16 h-16 bg-gradient-to-tr from-amber-400 via-orange-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-amber-500/25 transform -rotate-2 hover:rotate-0 transition-transform duration-300">
              <KeyRound className="w-8 h-8 text-white drop-shadow" />
            </div>
            <Sparkles className="w-5 h-5 text-cyan-300 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Karya Chat App</h1>
          <p className="text-slate-400 text-sm mt-1">Recover your account with your emergency key</p>
        </div>

        {newIssuedKey ? (
          <div className="space-y-6 animate-slide-up">
            <div className="bg-cyan-500/10 border border-cyan-400/30 rounded-2xl p-4 text-cyan-200 backdrop-blur-md">
              <p className="text-xs leading-relaxed">
                Your password was successfully updated! Here is your <strong>new replacement recovery key</strong>. Store it safely as your previous key has been invalidated.
              </p>
            </div>

            <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 flex items-center justify-between gap-3">
              <span className="font-mono text-sm tracking-wider text-cyan-400 select-all break-all font-semibold">
                {newIssuedKey}
              </span>
              <button
                onClick={() => {
                  soundEffects.playClick();
                  navigator.clipboard.writeText(newIssuedKey);
                  setCopied(true);
                  toast.success('Copied!');
                }}
                className="shrink-0 p-2.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-xl transition flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-cyan-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <button
              onClick={() => {
                soundEffects.playClick();
                navigate('/login');
              }}
              className="w-full py-3.5 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 active:scale-[0.98] text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Back to Login</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="bg-cyan-500/10 border border-cyan-400/20 rounded-xl p-3 flex items-start gap-2.5 text-cyan-200 text-xs leading-relaxed backdrop-blur-md">
              <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>Enter your username/email along with the 32-character recovery key provided during registration.</span>
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Username or Email
              </label>
              <div className="relative group">
                <User className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('identifier')}
                  type="text"
                  placeholder="alice"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.identifier && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.identifier.message}</p>}
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Emergency Recovery Key
              </label>
              <div className="relative group">
                <KeyRound className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('recoveryKey')}
                  type="text"
                  placeholder="XXXX-XXXX-XXXX-XXXX-..."
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 font-mono text-xs focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition"
                />
              </div>
              {errors.recoveryKey && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.recoveryKey.message}</p>}
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                New Password
              </label>
              <div className="relative group">
                <Lock className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('newPassword')}
                  type="password"
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.newPassword && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.newPassword.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Verifying key & updating...
                </span>
              ) : (
                <>
                  <span>Reset Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center pt-3 border-t border-white/10">
              <Link to="/login" className="text-cyan-400 hover:text-cyan-300 transition text-sm font-semibold">
                Back to Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
