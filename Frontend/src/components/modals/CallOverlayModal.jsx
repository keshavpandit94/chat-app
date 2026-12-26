import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  User,
  Users,
  MonitorUp,
  MonitorOff,
  Volume2,
  Headphones,
  SwitchCamera,
  ChevronDown,
  AlertCircle,
  Wifi,
} from 'lucide-react';
import toast from 'react-hot-toast';

const GroupPeerTile = ({ peer, isVideo }) => {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const hasVideoTrack = (peer.stream?.getVideoTracks()?.length || 0) > 0;

  useEffect(() => {
    if (!peer.stream) return;
    if (hasVideoTrack && videoRef.current) {
      videoRef.current.srcObject = peer.stream;
      videoRef.current.muted = false;
      videoRef.current.volume = 1.0;
      videoRef.current.play().catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.srcObject = peer.stream;
      audioRef.current.muted = false;
      audioRef.current.volume = 1.0;
      audioRef.current.play().catch(() => {});
    }
  }, [peer.stream, hasVideoTrack]);

  return (
    <div className="relative rounded-2xl bg-slate-900/80 border border-white/10 overflow-hidden flex items-center justify-center min-h-[160px] h-full">
      {!hasVideoTrack && (
        <audio ref={audioRef} autoPlay playsInline className="w-0 h-0 opacity-0 pointer-events-none absolute" />
      )}
      {hasVideoTrack || isVideo ? (
        <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
      ) : (
        <div className="flex flex-col items-center gap-2 p-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center overflow-hidden">
            {peer.peerUser?.avatarUrl ? (
              <img src={peer.peerUser.avatarUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <User className="w-7 h-7 text-white" />
            )}
          </div>
          <span className="text-xs font-semibold text-white">{peer.peerUser?.displayName || 'Participant'}</span>
        </div>
      )}
      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-lg bg-slate-950/75 text-[11px] text-slate-200 border border-white/10">
        {peer.peerUser?.displayName || 'Participant'}
      </span>
    </div>
  );
};

export const CallOverlayModal = ({
  callState, // { status, callType, peerUser, conversationId, targetOnline, isGroupCall, groupName }
  localStream,
  remoteStream,
  groupRemotePeers = [],
  iceState,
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
  const [micPermission, setMicPermission] = useState('granted');
  const [capabilities, setCapabilities] = useState({
    hasMic: true,
    hasCam: true,
    canSwitchOutput: false,
  });

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const isVideo =
    callState?.callType === 'video' ||
    (localStream?.getVideoTracks()?.length || 0) > 0 ||
    (remoteStream?.getVideoTracks()?.length || 0) > 0 ||
    groupRemotePeers.some((p) => (p.stream?.getVideoTracks()?.length || 0) > 0);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, isVideo, callState?.status]);

  useEffect(() => {
    if (!remoteStream || callState?.isGroupCall) return;

    const activeEl =
      isVideo && callState?.status === 'connected' ? remoteVideoRef.current : remoteAudioRef.current;
    const inactiveEl =
      isVideo && callState?.status === 'connected' ? remoteAudioRef.current : remoteVideoRef.current;

    if (inactiveEl) {
      inactiveEl.srcObject = null;
    }

    if (activeEl) {
      activeEl.srcObject = remoteStream;
      activeEl.muted = false;
      activeEl.volume = 1.0;
      activeEl
        .play()
        .then(() => setAudioBlocked(false))
        .catch(() => setAudioBlocked(true));
    }
  }, [remoteStream, isVideo, callState?.status, callState?.isGroupCall]);

  useEffect(() => {
    if (!callState) return;
    const inspectDevicesAndPermissions = async () => {
      try {
        if (navigator.permissions?.query) {
          const micPerm = await navigator.permissions.query({ name: 'microphone' }).catch(() => null);
          if (micPerm) {
            setMicPermission(micPerm.state);
            micPerm.onchange = () => setMicPermission(micPerm.state);
          }
        }
        const devices = navigator.mediaDevices?.enumerateDevices
          ? await navigator.mediaDevices.enumerateDevices()
          : [];
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        const hasMic = devices.some((d) => d.kind === 'audioinput') || (localStream?.getAudioTracks()?.length || 0) > 0;
        const hasCam = devices.some((d) => d.kind === 'videoinput') || (localStream?.getVideoTracks()?.length || 0) > 0;
        const canSwitchOutput =
          typeof HTMLMediaElement !== 'undefined' &&
          typeof HTMLMediaElement.prototype.setSinkId === 'function';

        setAudioOutputs(outputs);
        setCapabilities({ hasMic, hasCam, canSwitchOutput });
      } catch {
        // Ignore device enumeration restrictions
      }
    };
    inspectDevicesAndPermissions();
    navigator.mediaDevices?.addEventListener?.('devicechange', inspectDevicesAndPermissions);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', inspectDevicesAndPermissions);
    };
  }, [callState, localStream]);

  useEffect(() => {
    if (callState?.status !== 'connected') {
      setSeconds(0);
      return;
    }
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callState?.status]);

  if (!callState) return null;

  const getActiveMediaElement = () =>
    isVideo && callState.status === 'connected' ? remoteVideoRef.current : remoteAudioRef.current;

  const enableBlockedAudio = async () => {
    try {
      const el = getActiveMediaElement();
      if (el) {
        el.muted = false;
        el.volume = 1.0;
        await el.play();
        setAudioBlocked(false);
        toast.success('Call audio enabled');
      }
    } catch {
      toast.error('Unable to start audio playback — check device volume & site permissions');
    }
  };

  const applyAudioOutput = async (deviceId, label = '') => {
    setSelectedSinkId(deviceId);
    setShowAudioMenu(false);
    const el = getActiveMediaElement();
    if (!el) return;

    if (typeof el.setSinkId === 'function') {
      try {
        await el.setSinkId(deviceId);
        const lower = label.toLowerCase();
        setIsSpeakerOn(
          !lower.includes('headphone') && !lower.includes('earpiece') && !lower.includes('bluetooth')
        );
        toast.success(label ? `Audio: ${label}` : 'Audio output updated');
      } catch {
        toast.error('Could not switch audio output on this device');
      }
    } else {
      toast('Use your phone volume/Bluetooth panel to switch speaker & headphones');
    }
  };

  const toggleSpeakerQuick = async () => {
    const el = getActiveMediaElement();
    if (audioOutputs.length > 1 && typeof el?.setSinkId === 'function') {
      const nextSpeaker = !isSpeakerOn;
      const target =
        audioOutputs.find((d) =>
          nextSpeaker
            ? d.label.toLowerCase().includes('speaker')
            : d.label.toLowerCase().includes('headphone') ||
              d.label.toLowerCase().includes('earpiece') ||
              d.label.toLowerCase().includes('bluetooth')
        ) ||
        audioOutputs.find((d) => d.deviceId !== selectedSinkId) ||
        audioOutputs[0];

      if (target) {
        await applyAudioOutput(
          target.deviceId,
          target.label || (nextSpeaker ? 'Speaker' : 'Headphones / Earpiece')
        );
        setIsSpeakerOn(nextSpeaker);
        return;
      }
    }
    setIsSpeakerOn((prev) => !prev);
    if (el) el.volume = 1.0;
    toast(
      !isSpeakerOn
        ? 'Speaker mode active (OS manages routing on mobile Safari)'
        : 'Headphone / Earpiece mode active'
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

  const outgoingLabel = callState.targetOnline ? 'Ringing...' : 'Calling...';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-2xl flex items-center justify-center sm:p-4 animate-pop-in">
      <div className="glass-modal w-full h-[100dvh] sm:h-[88dvh] sm:max-h-[760px] sm:max-w-2xl rounded-none sm:rounded-3xl overflow-hidden flex flex-col justify-between relative">
        <audio ref={remoteAudioRef} autoPlay playsInline className="w-0 h-0 opacity-0 pointer-events-none absolute" />

        {/* Unified Top Header */}
        <div className="px-4 py-3.5 sm:px-6 glass-header flex items-center justify-between gap-3 z-20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center overflow-hidden shrink-0 border border-white/15">
              {callState.isGroupCall ? (
                <Users className="w-5 h-5 text-white" />
              ) : callState.peerUser?.avatarUrl ? (
                <img src={callState.peerUser.avatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <User className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                {callState.isGroupCall
                  ? callState.groupName || callState.peerUser?.displayName || 'Group Call'
                  : callState.peerUser?.displayName || 'PravahChat User'}
              </h3>
              <p className="text-xs text-cyan-300 font-medium flex items-center gap-1.5">
                {callState.status === 'incoming' &&
                  `Incoming ${callState.isGroupCall ? 'Group ' : ''}${isVideo ? 'Video' : 'Audio'} Call...`}
                {callState.status === 'outgoing' && outgoingLabel}
                {callState.status === 'connected' && (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-mono">{formatTime(seconds)}</span>
                    <span className="text-slate-400">
                      • {callState.isGroupCall ? `${groupRemotePeers.length + 1} in call` : isVideo ? 'Video' : 'Audio'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
            <span
              className={`px-2 py-1 rounded-full border flex items-center gap-1 ${
                iceState === 'connected' || iceState === 'completed'
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : iceState === 'failed'
                  ? 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                  : 'bg-cyan-500/15 border-cyan-400/30 text-cyan-200'
              }`}
              title={`WebRTC State: ${iceState || 'initializing'}`}
            >
              <Wifi className="w-3 h-3" />
              <span className="hidden sm:inline capitalize">{iceState || 'ready'}</span>
            </span>
            <span
              className={`px-2 py-1 rounded-full border ${
                micPermission === 'granted' && capabilities.hasMic
                  ? 'bg-white/5 border-white/10 text-slate-300'
                  : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
              }`}
              title={`Microphone permission: ${micPermission}`}
            >
              Mic
            </span>
            <span
              className={`px-2 py-1 rounded-full border ${
                capabilities.hasCam
                  ? 'bg-white/5 border-white/10 text-slate-300'
                  : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
              }`}
              title={capabilities.hasCam ? 'Camera ready' : 'No camera detected'}
            >
              Cam
            </span>
          </div>
        </div>

        {/* Center Stage */}
        <div className="flex-1 min-h-0 relative flex items-center justify-center bg-slate-950/60 overflow-hidden p-2 sm:p-4">
          {micPermission === 'denied' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-rose-500/25 border border-rose-400/50 text-rose-200 text-xs font-semibold flex items-center gap-2 shadow-lg max-w-[90%]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Microphone blocked — allow Mic in your mobile browser site settings</span>
            </div>
          )}

          {audioBlocked && callState.status === 'connected' && (
            <button
              onClick={enableBlockedAudio}
              className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-2 animate-pulse cursor-pointer shadow-lg"
            >
              <AlertCircle className="w-4 h-4" />
              Tap to Enable Call Sound
            </button>
          )}

          {callState.isGroupCall && callState.status === 'connected' ? (
            <>
              {groupRemotePeers.length > 0 ? (
                <div className="w-full h-full grid grid-cols-1 sm:grid-cols-2 gap-3 auto-rows-fr">
                  {groupRemotePeers.map((peer) => (
                    <GroupPeerTile key={peer.userId} peer={peer} isVideo={isVideo} />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-6">
                  <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-cyan-500 to-indigo-600 p-1 animate-pulse mb-4 flex items-center justify-center">
                    <Users className="w-12 h-12 text-white" />
                  </div>
                  <p className="text-base font-bold text-white">{callState.groupName}</p>
                  <p className="text-xs text-cyan-300 mt-1">Waiting for group members to join...</p>
                </div>
              )}

              {isVideo && (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute bottom-4 right-4 w-28 h-28 sm:w-32 sm:h-32 aspect-square rounded-2xl object-cover border-2 border-cyan-400/60 shadow-2xl bg-slate-900 z-20 ${
                    facingMode === 'user' && !isScreenSharing ? '-scale-x-100' : ''
                  }`}
                />
              )}
            </>
          ) : isVideo && callState.status === 'connected' ? (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover rounded-2xl"
              />
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`absolute bottom-4 right-4 w-28 h-28 sm:w-32 sm:h-32 aspect-square rounded-2xl object-cover border-2 border-cyan-400/60 shadow-2xl bg-slate-900 z-20 ${
                  facingMode === 'user' && !isScreenSharing ? '-scale-x-100' : ''
                }`}
              />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-6">
              <div className="relative mb-6">
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-gradient-to-tr from-cyan-500 via-sky-500 to-indigo-600 p-1 shadow-2xl shadow-cyan-500/30 animate-pulse">
                  <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center overflow-hidden">
                    {callState.isGroupCall ? (
                      <Users className="w-14 h-14 text-cyan-300" />
                    ) : callState.peerUser?.avatarUrl ? (
                      <img src={callState.peerUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-14 h-14 text-cyan-300" />
                    )}
                  </div>
                </div>
              </div>
              <p className="text-lg font-bold text-white">
                {callState.isGroupCall
                  ? callState.groupName || 'Group Call'
                  : callState.peerUser?.displayName || 'PravahChat User'}
              </p>
              <p className="text-sm text-cyan-300 mt-1">
                {callState.status === 'incoming' && 'Tap Accept to join the call'}
                {callState.status === 'outgoing' && outgoingLabel}
                {callState.status === 'connected' && 'Audio connected'}
              </p>
            </div>
          )}
        </div>

        {/* Unified Bottom Control Dock */}
        <div className="px-4 py-4 sm:py-5 glass-panel border-t border-white/10 flex flex-wrap items-center justify-center gap-3 sm:gap-4 z-20 shrink-0 relative">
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

              <div className="relative flex items-center">
                <button
                  onClick={toggleSpeakerQuick}
                  className={`p-3.5 rounded-full border transition cursor-pointer ${
                    isSpeakerOn
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                      : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                  }`}
                  title={isSpeakerOn ? 'Speaker On' : 'Headphone / Earpiece'}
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
                  <div className="absolute bottom-16 left-1/2 -translate-x-1/2 w-56 glass-panel border border-white/15 rounded-2xl p-1.5 shadow-2xl z-50 text-xs space-y-1">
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

              {isVideo && callState.status === 'connected' && onSwitchCamera && (
                <button
                  onClick={onSwitchCamera}
                  className="p-3.5 rounded-full border bg-white/10 border-white/15 text-white hover:bg-white/20 transition cursor-pointer"
                  title="Switch Front / Back Camera"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              )}

              {isVideo && callState.status === 'connected' && onToggleScreenShare && !callState.isGroupCall && (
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
