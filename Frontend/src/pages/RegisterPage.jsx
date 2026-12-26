import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { MessageSquare, Lock, Mail, User, ShieldCheck, Copy, Check, ArrowRight, Sparkles, PartyPopper } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { setAuth } from '../store/slices/authSlice.js';
import { soundEffects } from '../utils/soundEffects.js';
import { triggerConfetti } from '../utils/confetti.js';

const registerSchema = z.object({
  username: z.string().min(3, 'At least 3 characters').max(30).regex(/^[a-zA-Z0-9_]+$/, 'Alphanumeric and underscores only'),
  email: z.string().email('Invalid email address'),
  displayName: z.string().min(1, 'Display name required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const RegisterPage = () => {
  const [recoveryKey, setRecoveryKey] = useState(null);
  const [copied, setCopied] = useState(false);
  const [registeredData, setRegisteredData] = useState(null);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values) => {
    soundEffects.playClick();
    try {
      const res = await api.post('/auth/register', values);
      setRecoveryKey(res.data.recoveryKey);
      setRegisteredData(res.data);
      soundEffects.playReceive();
      triggerConfetti(0.5, 0.4);
      toast.success('Registration successful! Save your key.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    }
  };

  const handleCopyKey = () => {
    if (recoveryKey) {
      soundEffects.playClick();
      navigator.clipboard.writeText(recoveryKey);
      setCopied(true);
      toast.success('Recovery Key copied to clipboard!');
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const handleProceedToDashboard = () => {
    soundEffects.playClick();
    if (registeredData) {
      if (registeredData.refreshToken) {
        sessionStorage.setItem('__RT__', registeredData.refreshToken);
      }
      dispatch(setAuth({ user: registeredData.user, accessToken: registeredData.accessToken }));
      navigate('/');
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center aurora-bg p-4 sm:p-6 overflow-y-auto overflow-x-hidden select-none">
      <div className="absolute top-1/4 -right-20 w-72 sm:w-96 h-72 sm:h-96 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none animate-float" />
      <div className="absolute bottom-1/4 -left-20 w-72 sm:w-96 h-72 sm:h-96 bg-violet-500/20 rounded-full blur-3xl pointer-events-none animate-float" style={{ animationDelay: '2.5s' }} />

      <div className="relative w-full max-w-md glass-modal rounded-3xl p-6 sm:p-8 animate-pop-in my-auto">
        <div className="flex flex-col items-center mb-6">
          <div className="relative">
            <div className="w-16 h-16 bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-cyan-500/30 transform rotate-2 hover:rotate-0 transition-transform duration-300">
              <MessageSquare className="w-8 h-8 text-white drop-shadow" />
            </div>
            <Sparkles className="w-5 h-5 text-cyan-300 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Create Account</h1>
          <p className="text-slate-400 text-sm mt-1">Join PravahChat — encrypted glass workspace</p>
        </div>

        {recoveryKey ? (
          <div className="space-y-6 animate-slide-up">
            <div className="bg-amber-500/10 border border-amber-400/30 rounded-2xl p-4 text-amber-300 backdrop-blur-md">
              <div className="flex items-center gap-2 mb-2 font-semibold">
                <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                <span>Save Your Emergency Recovery Key</span>
              </div>
              <p className="text-xs text-amber-200/80 leading-relaxed">
                Zero-email architecture: this cryptographic key is the <strong>ONLY</strong> method to reset your password if forgotten. Store it offline securely!
              </p>
            </div>

            <div className="bg-slate-900/60 p-4 rounded-2xl border border-white/10 flex items-center justify-between gap-3">
              <span className="font-mono text-sm tracking-wider text-cyan-400 select-all break-all font-semibold">
                {recoveryKey}
              </span>
              <button
                onClick={handleCopyKey}
                className="shrink-0 p-2.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-xl transition flex items-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-cyan-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <button
              onClick={handleProceedToDashboard}
              className="w-full py-3.5 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 active:scale-[0.98] text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              <PartyPopper className="w-4 h-4" />
              <span>I've Saved It, Let's Chat!</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Display Name
              </label>
              <div className="relative group">
                <User className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('displayName')}
                  type="text"
                  placeholder="e.g. Alice Smith"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.displayName && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.displayName.message}</p>}
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Username
              </label>
              <div className="relative group">
                <span className="text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-2.5 font-mono text-sm font-bold transition-colors">@</span>
                <input
                  {...register('username')}
                  type="text"
                  placeholder="alice"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.username && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.username.message}</p>}
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Email
              </label>
              <div className="relative group">
                <Mail className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('email')}
                  type="email"
                  placeholder="alice@example.com"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.email && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">
                Password
              </label>
              <div className="relative group">
                <Lock className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3 transition-colors" />
                <input
                  {...register('password')}
                  type="password"
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
                />
              </div>
              {errors.password && <p className="text-rose-400 text-xs mt-1 font-medium">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 mt-2 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Generating cryptographic key...
                </span>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-center pt-3 border-t border-white/10">
              <span className="text-slate-400 text-sm">Already have an account? </span>
              <Link to="/login" className="text-cyan-400 hover:text-cyan-300 transition text-sm font-semibold">
                Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
