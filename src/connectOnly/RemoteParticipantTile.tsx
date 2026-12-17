import React, { useEffect, useRef } from 'react';
import {
  Ban,
  Eye,
  EyeOff,
  Flag,
  Mic,
  MicOff,
  ShieldAlert,
  UserX,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface RemoteParticipantData {
  id: string;
  name: string;
  avatarUrl?: string;
  isOnline: boolean;
  isFocusing: boolean;
  subjectLabel?: string;
  studyMinutesToday?: number;
  audioOptedIn: boolean;
  videoOptedIn: boolean;
  isSpeaking?: boolean;
  isHost?: boolean;
  stream?: MediaStream | null;
}

export interface RemoteParticipantTileProps {
  participant: RemoteParticipantData;
  isSelf?: boolean;
  viewerIsHost?: boolean;
  localMuted: boolean;
  localVolume: number; // 0..1
  localVideoHidden: boolean;
  isBlocked?: boolean;
  onToggleLocalMute: (participantId: string) => void;
  onChangeLocalVolume: (participantId: string, volume: number) => void;
  onToggleLocalHideVideo: (participantId: string) => void;
  onInspectProfile?: (participantId: string) => void;
  onBlockParticipant?: (participantId: string) => void;
  onReportParticipant?: (participantId: string) => void;
  onHostMuteParticipant?: (participantId: string) => void;
  onHostRemoveParticipant?: (participantId: string) => void;
}

export function RemoteParticipantTile({
  participant,
  isSelf = false,
  viewerIsHost = false,
  localMuted,
  localVolume,
  localVideoHidden,
  isBlocked = false,
  onToggleLocalMute,
  onChangeLocalVolume,
  onToggleLocalHideVideo,
  onInspectProfile,
  onBlockParticipant,
  onReportParticipant,
  onHostMuteParticipant,
  onHostRemoveParticipant,
}: RemoteParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clampedVolume = Math.max(0, Math.min(1, Number.isFinite(localVolume) ? localVolume : 1));

  const hasLiveVideoTrack = Boolean(
    participant.stream &&
      participant.stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );
  const showVideo = Boolean(
    !isBlocked && !localVideoHidden && participant.videoOptedIn && hasLiveVideoTrack && participant.stream
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (participant.stream && !isBlocked) {
      if (el.srcObject !== participant.stream) {
        el.srcObject = participant.stream;
      }
      el.muted = Boolean(isSelf || localMuted || !participant.audioOptedIn);
      el.volume = clampedVolume;
    } else {
      el.srcObject = null;
    }

    return () => {
      if (el) {
        el.srcObject = null;
      }
    };
  }, [participant.stream, participant.audioOptedIn, isSelf, localMuted, clampedVolume, isBlocked]);

  const initials =
    participant.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'S';

  if (isBlocked) {
    return (
      <article
        aria-label={`Blocked participant ${participant.name}`}
        style={{
          borderRadius: 18,
          padding: 12,
          background: 'rgba(18, 14, 12, 0.85)',
          border: '1px solid rgba(197, 139, 103, 0.14)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          minHeight: 72,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.55)', fontSize: '0.84rem' }}>
          <Ban size={15} aria-hidden="true" />
          <span>Participant blocked</span>
        </div>
        {onBlockParticipant && (
          <button
            type="button"
            onClick={() => onBlockParticipant(participant.id)}
            style={{
              minHeight: 36,
              padding: '0 12px',
              borderRadius: 9999,
              border: '1px solid rgba(197, 139, 103, 0.25)',
              background: 'rgba(197, 139, 103, 0.12)',
              color: '#ead7cb',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Unblock
          </button>
        )}
      </article>
    );
  }

  return (
    <article
      aria-label={`Participant ${participant.name}`}
      style={{
        borderRadius: 18,
        overflow: 'hidden',
        background: 'linear-gradient(180deg, rgba(28, 22, 19, 0.92) 0%, rgba(16, 13, 11, 0.96) 100%)',
        border: participant.isSpeaking && participant.audioOptedIn && !localMuted
          ? '1.5px solid #c58b67'
          : '1px solid rgba(197, 139, 103, 0.18)',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
      }}
    >
      {/* Video / Presence Stage */}
      <div
        style={{
          position: 'relative',
          aspectRatio: '16 / 10',
          background: 'radial-gradient(circle at 50% 25%, rgba(179, 118, 82, 0.16), rgba(10, 8, 7, 0.98) 78%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isSelf || localMuted || !participant.audioOptedIn}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: showVideo ? 'block' : 'none',
            transform: isSelf ? 'scaleX(-1)' : undefined,
          }}
        />

        {!showVideo && (
          <button
            type="button"
            onClick={() => onInspectProfile?.(participant.id)}
            disabled={!onInspectProfile}
            aria-label={onInspectProfile ? `View ${participant.name} study profile` : participant.name}
            style={{
              appearance: 'none',
              background: 'none',
              border: 0,
              cursor: onInspectProfile ? 'pointer' : 'default',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              color: '#f7efe9',
            }}
          >
            {participant.avatarUrl ? (
              <img
                src={participant.avatarUrl}
                alt={participant.name}
                referrerPolicy="no-referrer"
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '9999px',
                  objectFit: 'cover',
                  border: '2px solid rgba(197, 139, 103, 0.4)',
                }}
              />
            ) : (
              <span
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '9999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(179, 118, 82, 0.24)',
                  border: '1.5px solid rgba(197, 139, 103, 0.4)',
                  fontSize: '1rem',
                  fontWeight: 700,
                }}
              >
                {initials}
              </span>
            )}
            {localVideoHidden && participant.videoOptedIn && (
              <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.58)' }}>
                Video hidden locally
              </span>
            )}
          </button>
        )}

        {/* Top status pills */}
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 8,
            right: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              padding: '3px 8px',
              borderRadius: 9999,
              fontSize: '0.7rem',
              fontWeight: 600,
              background: 'rgba(10, 8, 7, 0.72)',
              border: '1px solid rgba(197, 139, 103, 0.2)',
              color: '#f2e4da',
              maxWidth: '65%',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {participant.isHost ? 'Host · ' : ''}
            {participant.subjectLabel || (participant.isFocusing ? 'Focusing' : participant.isOnline ? 'Online' : 'Offline')}
          </span>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 7px',
              borderRadius: 9999,
              background: 'rgba(10, 8, 7, 0.72)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: participant.audioOptedIn && !localMuted ? '#c58b67' : 'rgba(255,255,255,0.48)',
            }}
          >
            {participant.audioOptedIn ? <Mic size={12} aria-hidden="true" /> : <MicOff size={12} aria-hidden="true" />}
            {participant.videoOptedIn ? <Video size={12} aria-hidden="true" /> : <VideoOff size={12} aria-hidden="true" />}
          </span>
        </div>
      </div>

      {/* Info + Audio/Video & Safety Controls */}
      <div style={{ padding: '10px 10px 10px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button
            type="button"
            onClick={() => onInspectProfile?.(participant.id)}
            disabled={!onInspectProfile}
            style={{
              appearance: 'none',
              background: 'none',
              border: 0,
              padding: 0,
              color: '#ffffff',
              fontSize: '0.88rem',
              fontWeight: 600,
              textAlign: 'left',
              cursor: onInspectProfile ? 'pointer' : 'default',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0,
            }}
          >
            {participant.name}
            {isSelf ? ' (You)' : ''}
          </button>

          {typeof participant.studyMinutesToday === 'number' && (
            <span
              style={{
                fontSize: '0.75rem',
                fontVariantNumeric: 'tabular-nums',
                color: '#cfa081',
                flexShrink: 0,
              }}
            >
              {participant.studyMinutesToday}m
            </span>
          )}
        </div>

        {!isSelf && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onToggleLocalMute(participant.id)}
              aria-pressed={localMuted}
              aria-label={localMuted ? `Unmute ${participant.name} locally` : `Mute ${participant.name} locally`}
              style={{
                minWidth: 36,
                minHeight: 36,
                borderRadius: 10,
                border: '1px solid rgba(197, 139, 103, 0.2)',
                background: localMuted ? 'rgba(197, 139, 103, 0.2)' : 'rgba(255,255,255,0.05)',
                color: localMuted ? '#f0c4a8' : '#e6dcd5',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {localMuted ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
            </button>

            <label
              style={{
                flex: 1,
                minWidth: 68,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.72rem',
                color: 'rgba(255,255,255,0.6)',
              }}
            >
              <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
                Volume for {participant.name}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={localMuted ? 0 : Math.round(clampedVolume * 100)}
                onChange={(e) => onChangeLocalVolume(participant.id, Number(e.target.value) / 100)}
                aria-label={`Volume for ${participant.name}`}
                style={{ width: '100%', accentColor: '#c58b67', cursor: 'pointer' }}
              />
            </label>

            <button
              type="button"
              onClick={() => onToggleLocalHideVideo(participant.id)}
              aria-pressed={localVideoHidden}
              aria-label={localVideoHidden ? `Show ${participant.name} video` : `Hide ${participant.name} video`}
              style={{
                minWidth: 36,
                minHeight: 36,
                borderRadius: 10,
                border: '1px solid rgba(197, 139, 103, 0.2)',
                background: localVideoHidden ? 'rgba(197, 139, 103, 0.2)' : 'rgba(255,255,255,0.05)',
                color: localVideoHidden ? '#f0c4a8' : '#e6dcd5',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {localVideoHidden ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            </button>

            {onBlockParticipant && (
              <button
                type="button"
                onClick={() => onBlockParticipant(participant.id)}
                aria-label={`Block ${participant.name}`}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.04)',
                  color: 'rgba(255,255,255,0.72)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Ban size={14} aria-hidden="true" />
              </button>
            )}

            {onReportParticipant && (
              <button
                type="button"
                onClick={() => onReportParticipant(participant.id)}
                aria-label={`Report ${participant.name}`}
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.04)',
                  color: 'rgba(255,255,255,0.72)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Flag size={14} aria-hidden="true" />
              </button>
            )}

            {viewerIsHost && onHostMuteParticipant && participant.audioOptedIn && (
              <button
                type="button"
                onClick={() => onHostMuteParticipant(participant.id)}
                aria-label={`Host mute ${participant.name}`}
                title="Host mute"
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 10,
                  border: '1px solid rgba(235, 130, 80, 0.28)',
                  background: 'rgba(179, 118, 82, 0.14)',
                  color: '#f2c1a0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <ShieldAlert size={14} aria-hidden="true" />
              </button>
            )}

            {viewerIsHost && onHostRemoveParticipant && (
              <button
                type="button"
                onClick={() => onHostRemoveParticipant(participant.id)}
                aria-label={`Remove ${participant.name} from room`}
                title="Remove from room"
                style={{
                  minWidth: 36,
                  minHeight: 36,
                  borderRadius: 10,
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  background: 'rgba(239, 68, 68, 0.12)',
                  color: '#fca5a5',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <UserX size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
