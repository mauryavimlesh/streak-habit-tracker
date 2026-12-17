import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  SwitchCamera,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Flame,
  Shield,
  Zap,
} from 'lucide-react';
import { CallSession, CallType } from '../../lib/connect/connectTypes';
import { triggerHaptic } from '../../lib/haptics';

interface ActiveCallOverlayProps {
  call: CallSession;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
  onEndCall: () => void;
  onToggleAudio: (muted: boolean) => void;
  onToggleVideo: (videoOff: boolean) => void;
  onSwitchCamera: () => void;
}

export function ActiveCallOverlay({
  call,
  localStream,
  remoteStream,
  connectionState,
  onEndCall,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
}: ActiveCallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(call.type === 'voice');
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  // Timer
  useEffect(() => {
    if (connectionState === 'connected' || call.status === 'connected') {
      const interval = setInterval(() => {
        setCallSeconds((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [connectionState, call.status]);

  // Attach local stream
  useEffect(() => {
    if (localVideoRef.current && localStream && call.type === 'video') {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, call.type]);

  // Attach remote stream
  useEffect(() => {
    if (remoteStream) {
      if (remoteVideoRef.current && call.type === 'video') {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
    }
  }, [remoteStream, call.type]);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleToggleMic = () => {
    triggerHaptic('tap');
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    onToggleAudio(next);
  };

  const handleToggleCam = () => {
    triggerHaptic('tap');
    const next = !isVideoMuted;
    setIsVideoMuted(next);
    onToggleVideo(next);
  };

  const peerDisplayName = call.receiverDisplayName || call.receiverUsername;
  const peerAvatar = call.receiverAvatarUrl;

  return (
    <div className="fixed inset-0 z-50 bg-[#090b11] text-white flex flex-col justify-between overflow-hidden select-none animate-in fade-in duration-300">
      {/* Background Remote Video for video call */}
      {call.type === 'video' ? (
        <div className="absolute inset-0 z-0 bg-black">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          {(!remoteStream || remoteStream.getVideoTracks().length === 0) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md">
              <div className="w-24 h-24 rounded-full bg-accent-primary/20 border-2 border-accent-primary/40 flex items-center justify-center text-3xl font-black text-accent-primary mb-4 shadow-[0_0_30px_rgba(163,230,53,0.25)]">
                {peerAvatar ? (
                  <img
                    src={peerAvatar}
                    alt={peerDisplayName}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  peerDisplayName.slice(0, 2).toUpperCase()
                )}
              </div>
              <p className="text-sm font-semibold text-[#8c94a8]">Camera is turned off</p>
            </div>
          )}
        </div>
      ) : (
        /* Voice Call Ambient Glowing Canvas */
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#0d101a] via-[#090b11] to-[#06070a]">
          <div className="absolute w-96 h-96 rounded-full bg-accent-primary/10 blur-3xl pointer-events-none animate-pulse" />
          <div className="relative z-10 flex flex-col items-center gap-6">
            <div className="relative">
              <div className="w-32 h-32 rounded-full bg-[#121622] border-2 border-accent-primary/40 flex items-center justify-center text-4xl font-extrabold text-accent-primary shadow-[0_0_50px_rgba(163,230,53,0.3)] animate-pulse">
                {peerAvatar ? (
                  <img
                    src={peerAvatar}
                    alt={peerDisplayName}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  peerDisplayName.slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="absolute -bottom-2 -right-2 px-2.5 py-1 rounded-full bg-[#141822] border border-accent-primary/50 text-[10px] font-bold text-accent-primary shadow flex items-center gap-1">
                <Flame className="w-3 h-3 fill-accent-primary" />
                <span>Voice</span>
              </div>
            </div>

            <div className="text-center space-y-1">
              <h2 className="text-2xl font-black text-white tracking-tight">{peerDisplayName}</h2>
              <p className="text-xs text-cyan-400 font-mono">@{call.receiverUsername}</p>
            </div>
          </div>
        </div>
      )}

      {/* Hidden audio element for remote voice */}
      <audio ref={remoteAudioRef} autoPlay playsInline muted={isSpeakerMuted} />

      {/* TOP BAR: Caller details & status */}
      <header className="relative z-20 p-4 sm:p-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface-card border border-white/10 flex items-center justify-center text-accent-primary font-bold overflow-hidden shadow">
            {peerAvatar ? (
              <img src={peerAvatar} alt={peerDisplayName} className="w-full h-full object-cover" />
            ) : (
              peerDisplayName.slice(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <h3 className="font-bold text-sm text-white">{peerDisplayName}</h3>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  connectionState === 'connected' ? 'bg-accent-primary animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-[#8c94a8] font-medium">
                {connectionState === 'connected'
                  ? formatTimer(callSeconds)
                  : connectionState === 'connecting'
                  ? 'Connecting...'
                  : 'Ringing...'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {call.type === 'video' && (
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {/* PiP Local Video (For Video Calls) */}
      {call.type === 'video' && (
        <div className="absolute top-20 right-4 z-20 w-28 sm:w-36 h-40 sm:h-48 rounded-2xl bg-black/60 border border-white/20 shadow-2xl overflow-hidden backdrop-blur-md">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100"
          />
          {isVideoMuted && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-[10px] text-text-muted">
              Camera Off
            </div>
          )}
        </div>
      )}

      {/* BOTTOM ACTION BAR */}
      <footer className="relative z-20 p-6 sm:p-8 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col items-center gap-4">
        {/* Connection status tag */}
        <div className="text-[11px] font-semibold text-text-muted px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/5">
          End-to-End Encrypted WebRTC Peer Stream
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-center gap-4 sm:gap-6">
          {/* Mute Mic */}
          <button
            onClick={handleToggleMic}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
              isAudioMuted
                ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
            }`}
            title={isAudioMuted ? 'Unmute' : 'Mute'}
          >
            {isAudioMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>

          {/* Toggle Camera (if video call) */}
          {call.type === 'video' && (
            <button
              onClick={handleToggleCam}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
                isVideoMuted
                  ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                  : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
              }`}
              title={isVideoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {isVideoMuted ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
            </button>
          )}

          {/* Switch Camera Front/Back */}
          {call.type === 'video' && (
            <button
              onClick={() => {
                triggerHaptic('tap');
                onSwitchCamera();
              }}
              className="w-14 h-14 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/10 flex items-center justify-center transition-all cursor-pointer shadow-lg"
              title="Flip Camera"
            >
              <SwitchCamera className="w-6 h-6" />
            </button>
          )}

          {/* Speaker Mute */}
          <button
            onClick={() => {
              triggerHaptic('tap');
              setIsSpeakerMuted(!isSpeakerMuted);
            }}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
              isSpeakerMuted
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/10'
            }`}
            title={isSpeakerMuted ? 'Unmute Speaker' : 'Mute Speaker'}
          >
            {isSpeakerMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
          </button>

          {/* END CALL BUTTON */}
          <button
            onClick={() => {
              triggerHaptic('warning');
              onEndCall();
            }}
            className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-all shadow-[0_0_30px_rgba(239,68,68,0.5)] active:scale-95 cursor-pointer ml-2"
            title="End Call"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
        </div>
      </footer>
    </div>
  );
}
