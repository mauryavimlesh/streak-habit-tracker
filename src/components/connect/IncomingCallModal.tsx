import React, { useEffect } from 'react';
import { Phone, PhoneOff, Video, Mic, Flame } from 'lucide-react';
import { CallSession } from '../../lib/connect/connectTypes';
import { triggerHaptic } from '../../lib/haptics';

interface IncomingCallModalProps {
  call: CallSession;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({ call, onAccept, onDecline }: IncomingCallModalProps) {
  const callerName = call.callerDisplayName || call.callerUsername;
  const isVideo = call.type === 'video';

  // Play subtle periodic vibration
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const interval = setInterval(() => {
        try {
          navigator.vibrate([200, 100, 200]);
        } catch {}
      }, 2000);
      return () => clearInterval(interval);
    }
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-[32px] bg-[#10141f] border border-[#232a3d] p-6 shadow-2xl text-center relative overflow-hidden space-y-6">
        {/* Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-accent-primary/10 rounded-full blur-3xl pointer-events-none" />

        {/* Call Type Pill */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-xs font-semibold text-accent-primary">
          {isVideo ? <Video className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>Incoming {isVideo ? 'Video' : 'Voice'} Call</span>
        </div>

        {/* Caller Avatar Pulse */}
        <div className="relative mx-auto w-24 h-24">
          <div className="absolute inset-0 rounded-full bg-accent-primary/20 animate-ping opacity-75" />
          <div className="relative w-24 h-24 rounded-full bg-[#181f2f] border-2 border-accent-primary/40 flex items-center justify-center text-3xl font-black text-accent-primary overflow-hidden shadow-[0_0_30px_rgba(163,230,53,0.3)]">
            {call.callerAvatarUrl ? (
              <img src={call.callerAvatarUrl} alt={callerName} className="w-full h-full object-cover" />
            ) : (
              callerName.slice(0, 2).toUpperCase()
            )}
          </div>
        </div>

        {/* Caller Information */}
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-white tracking-tight">{callerName}</h3>
          <p className="text-xs text-cyan-400 font-mono">@{call.callerUsername}</p>
          <p className="text-[11px] text-text-muted pt-1">STREAKLOOP Accountability Circle</p>
        </div>

        {/* Accept & Decline Buttons */}
        <div className="flex items-center justify-center gap-6 pt-2">
          {/* Decline */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={() => {
                triggerHaptic('warning');
                onDecline();
              }}
              className="w-16 h-16 rounded-full bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/40 flex items-center justify-center transition-all cursor-pointer shadow-lg active:scale-95"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-[11px] text-text-muted font-medium">Decline</span>
          </div>

          {/* Accept */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={() => {
                triggerHaptic('success');
                onAccept();
              }}
              className="w-16 h-16 rounded-full bg-accent-primary hover:bg-accent-primary/90 text-black flex items-center justify-center transition-all cursor-pointer shadow-[0_0_30px_rgba(163,230,53,0.4)] active:scale-95 animate-bounce"
            >
              {isVideo ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
            </button>
            <span className="text-[11px] text-accent-primary font-bold">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
