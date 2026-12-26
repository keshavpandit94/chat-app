import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  User,
  MonitorUp,
  MonitorOff,
  Volume2,
  Headphones,
  SwitchCamera,
  ChevronDown,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';

export const CallOverlayModal = ({
  callState, // { status: 'outgoing' | 'incoming' | 'connected', callType: 'audio' | 'video', peerUser, conversationId }
  localStream,
  remoteStream,
  isScreenSharing,
  facingMode,
  onToggleScreenShare,
  onSwitchCamera,
  onToggleVideoCall,
  onAccept,
  onReject,
  onEnd,
}) => {
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioOutputs, setAudioOutputs] = useState([]);
  const [selectedSinkId, setSelectedSinkId] = useState('default');
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [showAudioMenu, setShowAudioMenu] = useState(false);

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
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current
          .play()
          .then(() => setAudioBlocked(false))
          .catch(() => setAudioBlocked(true));
      }
    }
  }, [remoteStream]);

  useEffect(() => {
    if (!callState) return;
    const loadAudioOutputs = async () => {
      try {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        setAudioOutputs(outputs);
      } catch {
        // Ignore device enumeration errors
      }
    };
    loadAudioOutputs();
    navigator.mediaDevices?.addEventListener?.('devicechange', loadAudioOutputs);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', loadAudioOutputs);
    };
  }, [callState]);

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setSeconds(0);
      return;
    }
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState?.status]);

  if (!callState) return null;

  const enableBlockedAudio = async () => {
    try {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = false;
        await remoteAudioRef.current.play();
        setAudioBlocked(false);
        toast.success('Call audio enabled');
      }
    } catch {
      toast.error('Unable to start audio playback');
    }
  };

  const applyAudioOutput = async (deviceId, label = '') => {
    setSelectedSinkId(deviceId);
    setShowAudioMenu(false);
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;

    if (typeof audioEl.setSinkId === 'function') {
      try {
        await audioEl.setSinkId(deviceId);
        const lower = label.toLowerCase();
        setIsSpeakerOn(!lower.includes('headphone') && !lower.includes('earpiece') && !lower.includes('bluetooth'));
        toast.success(label ? `Audio: ${label}` : 'Audio output updated');
      } catch {
        toast.error('Could not switch audio output on this device');
      }
    } else {
      toast('Use your phone volume/Bluetooth menu to switch speaker & headphones');
    }
  };

  const toggleSpeakerQuick = async () => {
    if (audioOutputs.length > 1 && typeof remoteAudioRef.current?.setSinkId === 'function') {
      const nextSpeaker = !isSpeakerOn;
      const target =
        audioOutputs.find((d) =>
          nextSpeaker
            ? d.label.toLowerCase().includes('speaker')
            : d.label.toLowerCase().includes('headphone') ||
              d.label.toLowerCase().includes('earpiece') ||
              d.label.toLowerCase().includes('bluetooth')
        ) || audioOutputs.find((d) => d.deviceId !== selectedSinkId) || audioOutputs[0];

      if (target) {
        await applyAudioOutput(target.deviceId, target.label || (nextSpeaker ? 'Speaker' : 'Headphones / Earpiece'));
        setIsSpeakerOn(nextSpeaker);
        return;
      }
    }
    setIsSpeakerOn((prev) => !prev);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = 1.0;
    }
    toast(
      !isSpeakerOn
        ? 'Speaker mode requested (OS controls hardware routing on iOS/mobile)'
        : 'Headphone / Earpiece mode requested'
    );
  };

  const toggleMic = () => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = isMicMuted;
    });
    setIsMicMuted(!isMicMuted);
  };

  const toggleCamera = async () => {
    const videoTracks = localStream?.getVideoTracks() || [];
    if (videoTracks.length > 0) {
      videoTracks.forEach((track) => {
        track.enabled = isCameraOff;
      });
      setIsCameraOff(!isCameraOff);
    } else if (onToggleVideoCall) {
      await onToggleVideoCall();
      setIsCameraOff(false);
    }
  };

  const formatTime = (s) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const isVideo =
    callState.callType === 'video' ||
    (localStream?.getVideoTracks()?.length || 0) > 0 ||
    (remoteStream?.getVideoTracks()?.length || 0) > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-4 animate-pop-in">
      <div className="glass-modal rounded-3xl w-full max-w-2xl overflow-hidden flex flex-col items-center p-5 sm:p-8 relative max-h-[95dvh] overflow-y-auto">
        {/* Dedicated sr-only audio element (not display:none so mobile Safari/Chrome plays reliably) */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

        {/* Mobile Autoplay Unblock Banner */}
        {audioBlocked && callState.status === 'connected' && (
          <button
            onClick={enableBlockedAudio}
            className="mb-4 px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-2 animate-pulse cursor-pointer"
          >
            <AlertCircle className="w-4 h-4" />
            Tap here to enable call sound
          </button>
        )}

        {/* Video Stage */}
        {isVideo && callState.status === 'connected' ? (
          <div className="relative w-full aspect-video bg-slate-900/80 rounded-2xl overflow-hidden border border-white/10 mb-5">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`absolute bottom-3 right-3 w-24 sm:w-36 aspect-video rounded-xl object-cover border-2 border-cyan-400/50 shadow-xl bg-slate-950 ${
                facingMode === 'user' && !isScreenSharing ? '-scale-x-100' : ''
              }`}
            />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/70 backdrop-blur-md text-xs text-cyan-300 font-mono border border-white/10">
              {formatTime(seconds)}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center my-5">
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
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 mt-2 relative">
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
              {/* Mic Mute */}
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

              {/* Speaker / Headphone Output Switcher */}
              <div className="relative flex items-center">
                <button
                  onClick={toggleSpeakerQuick}
                  className={`p-3.5 rounded-full border transition cursor-pointer ${
                    isSpeakerOn
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                      : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                  }`}
                  title={isSpeakerOn ? 'Speaker On (Tap to switch)' : 'Headphone / Earpiece'}
                >
                  {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
                </button>
                {audioOutputs.length > 0 && (
                  <button
                    onClick={() => setShowAudioMenu((prev) => !prev)}
                    className="ml-1 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 border border-white/10 cursor-pointer"
                    title="Select Audio Output Device"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                )}

                {showAudioMenu && (
                  <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-56 glass-panel border border-white/15 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase text-slate-400">
                      Audio Output
                    </div>
                    {audioOutputs.map((dev, idx) => (
                      <button
                        key={dev.deviceId || idx}
                        onClick={() => applyAudioOutput(dev.deviceId, dev.label || `Output ${idx + 1}`)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl truncate transition cursor-pointer ${
                          selectedSinkId === dev.deviceId
                            ? 'bg-cyan-500/25 text-cyan-200 font-semibold'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {dev.label || `Speaker / Output ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Video Toggle / Upgrade Audio -> Video */}
              <button
                onClick={toggleCamera}
                className={`p-3.5 rounded-full border transition cursor-pointer ${
                  isCameraOff || !isVideo
                    ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
                title={!isVideo ? 'Switch to Video Call' : isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isCameraOff || !isVideo ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>

              {/* Front / Back Camera Switcher */}
              {isVideo && callState.status === 'connected' && onSwitchCamera && (
                <button
                  onClick={onSwitchCamera}
                  className="p-3.5 rounded-full border bg-white/10 border-white/15 text-white hover:bg-white/20 transition cursor-pointer"
                  title="Switch Front / Back Camera"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              )}

              {/* Screen Share */}
              {isVideo && callState.status === 'connected' && onToggleScreenShare && (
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

              {/* End Call */}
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
