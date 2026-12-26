import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { MessageSquare, Lock, User, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { setAuth } from '../store/slices/authSlice.js';
import { soundEffects } from '../utils/soundEffects.js';

const loginSchema = z.object({
  identifier: z.string().min(1, 'Username or email required'),
  password: z.string().min(1, 'Password required'),
  totpCode: z.string().optional(),
});

export const LoginPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values) => {
    soundEffects.playClick();
    try {
      const res = await api.post('/auth/login', values);
      if (res.data?.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        toast(res.data.message || 'Enter your 6-digit authenticator code');
        return;
      }
      if (res.data.refreshToken) {
        sessionStorage.setItem('__RT__', res.data.refreshToken);
      }
      dispatch(setAuth({ user: res.data.user, accessToken: res.data.accessToken }));
      soundEffects.playSend();
      toast.success('Welcome back!');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center aurora-bg p-4 sm:p-6 overflow-y-auto overflow-x-hidden select-none">
      <div className="absolute top-1/4 -left-20 w-72 sm:w-96 h-72 sm:h-96 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none animate-float" />
      <div className="absolute bottom-1/4 -right-20 w-72 sm:w-96 h-72 sm:h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none animate-float" style={{ animationDelay: '3s' }} />

      <div className="relative w-full max-w-md glass-modal rounded-3xl p-6 sm:p-8 animate-pop-in my-auto">
        <div className="flex flex-col items-center mb-8">
          <div className="relative">
            <div className="w-16 h-16 bg-gradient-to-tr from-cyan-400 via-sky-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-cyan-500/30 transform -rotate-2 hover:rotate-0 transition-transform duration-300">
              <MessageSquare className="w-8 h-8 text-white drop-shadow" />
            </div>
            <Sparkles className="w-5 h-5 text-cyan-300 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">PravahChat</h1>
          <p className="text-slate-400 text-sm mt-1">Sign in to your frosted glass workspace</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label className="block text-xs text-slate-400 uppercase tracking-wider mb-1.5 font-semibold">
              Username or Email
            </label>
            <div className="relative group">
              <User className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3.5 transition-colors" />
              <input
                {...register('identifier')}
                type="text"
                placeholder="alice or alice@example.com"
                className="w-full pl-11 pr-4 py-3 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
              />
            </div>
            {errors.identifier && <p className="text-rose-400 text-xs mt-1.5 font-medium">{errors.identifier.message}</p>}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs text-slate-400 uppercase tracking-wider font-semibold">
                Password
              </label>
              <Link to="/reset-password" className="text-xs text-cyan-400 hover:text-cyan-300 transition hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative group">
              <Lock className="w-5 h-5 text-slate-400 group-focus-within:text-cyan-400 absolute left-3.5 top-3.5 transition-colors" />
              <input
                {...register('password')}
                type="password"
                placeholder="••••••••"
                className="w-full pl-11 pr-4 py-3 bg-slate-900/50 backdrop-blur-md border border-white/10 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm"
              />
            </div>
            {errors.password && <p className="text-rose-400 text-xs mt-1.5 font-medium">{errors.password.message}</p>}
          </div>

          {requiresTwoFactor && (
            <div className="animate-pop-in">
              <label className="block text-xs text-cyan-300 uppercase tracking-wider mb-1.5 font-semibold">
                Authenticator 2FA Code
              </label>
              <div className="relative group">
                <ShieldCheck className="w-5 h-5 text-cyan-400 absolute left-3.5 top-3.5" />
                <input
                  {...register('totpCode')}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  className="w-full pl-11 pr-4 py-3 bg-slate-900/50 backdrop-blur-md border border-cyan-400/40 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition text-sm tracking-widest font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 mt-2 bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 active:scale-[0.98] disabled:opacity-50 text-white font-semibold rounded-xl transition shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Signing in...
              </span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="text-center pt-3 border-t border-white/10">
            <span className="text-slate-400 text-sm">Don't have an account? </span>
            <Link to="/register" className="text-cyan-400 hover:text-cyan-300 transition text-sm font-semibold">
              Create one now
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
};
