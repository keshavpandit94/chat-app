import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, User, MonitorUp, MonitorOff } from 'lucide-react';

export const CallOverlayModal = ({
  callState, // { status: 'outgoing' | 'incoming' | 'connected', callType: 'audio' | 'video', peerUser, conversationId }
  localStream,
  remoteStream,
  isScreenSharing,
  onToggleScreenShare,
  onAccept,
  onReject,
  onEnd,
}) => {
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteStream) {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
    }
  }, [remoteStream]);

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setSeconds(0);
      return;
    }
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState?.status]);

  if (!callState) return null;

  const toggleMic = () => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = isMicMuted;
    });
    setIsMicMuted(!isMicMuted);
  };

  const toggleCamera = () => {
    if (!localStream) return;
    localStream.getVideoTracks().forEach((track) => {
      track.enabled = isCameraOff;
    });
    setIsCameraOff(!isCameraOff);
  };

  const formatTime = (s) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const isVideo = callState.callType === 'video';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-2xl flex items-center justify-center p-4 animate-pop-in">
      <div className="glass-modal rounded-3xl w-full max-w-2xl overflow-hidden flex flex-col items-center p-6 sm:p-8 relative">
        {/* Hidden audio element for audio-only calls */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        {/* Video Stage */}
        {isVideo && callState.status === 'connected' ? (
          <div className="relative w-full aspect-video bg-slate-900/80 rounded-2xl overflow-hidden border border-white/10 mb-6">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-3 right-3 w-28 sm:w-36 aspect-video rounded-xl object-cover border-2 border-cyan-400/50 shadow-xl bg-slate-950"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center text-center my-6">
            <div className="relative mb-5">
              <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-cyan-500 via-sky-500 to-indigo-600 p-1 shadow-2xl shadow-cyan-500/30 animate-pulse">
                <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center overflow-hidden">
                  {callState.peerUser?.avatarUrl ? (
                    <img src={callState.peerUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-10 h-10 text-cyan-300" />
                  )}
                </div>
              </div>
            </div>
            <h3 className="text-xl font-extrabold text-white tracking-tight">
              {callState.peerUser?.displayName || 'PravahChat User'}
            </h3>
            <p className="text-sm text-cyan-300 mt-1 font-medium">
              {callState.status === 'incoming' &&
                `Incoming ${isVideo ? 'Video' : 'Audio'} Call...`}
              {callState.status === 'outgoing' &&
                `Calling (${isVideo ? 'Video' : 'Audio'})...`}
              {callState.status === 'connected' && formatTime(seconds)}
            </p>
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center gap-4 mt-2">
          {callState.status === 'incoming' ? (
            <>
              <button
                onClick={onReject}
                className="p-4 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/30 transition cursor-pointer"
                title="Decline Call"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
              <button
                onClick={onAccept}
                className="p-4 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-white shadow-lg shadow-emerald-500/30 transition cursor-pointer animate-bounce"
                title="Accept Call"
              >
                <Phone className="w-6 h-6" />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={toggleMic}
                className={`p-3.5 rounded-full border transition cursor-pointer ${
                  isMicMuted
                    ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
                title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isVideo && (
                <>
                  <button
                    onClick={toggleCamera}
                    className={`p-3.5 rounded-full border transition cursor-pointer ${
                      isCameraOff
                        ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                        : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                    }`}
                    title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
                  >
                    {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                  </button>

                  {callState.status === 'connected' && onToggleScreenShare && (
                    <button
                      onClick={onToggleScreenShare}
                      className={`p-3.5 rounded-full border transition cursor-pointer ${
                        isScreenSharing
                          ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-300'
                          : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                      }`}
                      title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                    >
                      {isScreenSharing ? <MonitorOff className="w-5 h-5" /> : <MonitorUp className="w-5 h-5" />}
                    </button>
                  )}
                </>
              )}

              <button
                onClick={onEnd}
                className="p-4 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/30 transition cursor-pointer"
                title="End Call"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
