import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Users, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { setActiveConversationId } from '../store/slices/chatSlice.js';

export const JoinGroupPage = () => {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [status, setStatus] = useState('joining'); // 'joining' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let isMounted = true;
    const joinGroup = async () => {
      try {
        const res = await api.post(`/conversations/join/${inviteCode}`);
        if (!isMounted) return;
        setStatus('success');
        dispatch(setActiveConversationId(res.data.conversationId));
        toast.success('Joined group successfully!');
        setTimeout(() => navigate('/', { replace: true }), 1200);
      } catch (err) {
        if (!isMounted) return;
        setStatus('error');
        setErrorMessage(err.response?.data?.message || 'Invalid or expired invite link');
      }
    };

    if (inviteCode) {
      joinGroup();
    }
    return () => {
      isMounted = false;
    };
  }, [inviteCode, dispatch, navigate]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-[#0c1317] p-4 select-none">
      <div className="w-full max-w-md glass-modal rounded-3xl p-8 border border-white/10 shadow-2xl text-center animate-pop-in">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-[#00a884] to-[#25d366] flex items-center justify-center mb-4 shadow-lg shadow-[#00a884]/25">
          {status === 'joining' && <Users className="w-8 h-8 text-white animate-pulse" />}
          {status === 'success' && <CheckCircle2 className="w-8 h-8 text-white" />}
          {status === 'error' && <AlertTriangle className="w-8 h-8 text-amber-200" />}
        </div>

        <h1 className="text-xl font-extrabold text-white mb-2">
          {status === 'joining' && 'Joining Karya Chat Group...'}
          {status === 'success' && 'Welcome to the Group!'}
          {status === 'error' && 'Unable to Join Group'}
        </h1>

        <p className="text-sm text-[#8696a0] mb-6">
          {status === 'joining' && 'Verifying your invite link and syncing conversation history.'}
          {status === 'success' && 'Redirecting you to the group chat now...'}
          {status === 'error' && errorMessage}
        </p>

        {status === 'error' && (
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#00a884] hover:bg-[#008f6f] text-white font-semibold rounded-xl transition text-sm"
          >
            <span>Back to Karya Chat</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </div>
  );
};
