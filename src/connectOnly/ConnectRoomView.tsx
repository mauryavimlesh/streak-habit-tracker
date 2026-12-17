import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Pin,
  PlaySquare,
  Send,
  Shield,
  Timer,
  Trash2,
  Unlock,
  Users,
  Video,
  VideoOff,
  VolumeX,
} from 'lucide-react';
import { CameraPreviewModal } from './CameraPreviewModal';
import { MemberProfileSheet } from './MemberProfileSheet';
import { RemoteParticipantTile } from './RemoteParticipantTile';
import { ReportModal } from './ReportModal';
import { extractYouTubeFromText, parseYouTubeUrl } from './youtubeParser';
import type {
  ConnectRoomState,
  ConnectUserProfile,
  GroupChatMessage,
  ReportSubmission,
  StreakVideoComment,
  StudyRoomMode,
} from './types';
import './connect-copper.css';

export interface ConnectRoomViewProps {
  room: ConnectRoomState;
  currentUserId: string;
  messages: GroupChatMessage[];
  videoComments: StreakVideoComment[];
  memberProfiles: Record<string, ConnectUserProfile>;
  blockedUserIds: string[];
  onLeaveRoom: () => void;
  onUpdateLocalMedia: (opts: { audioOptIn: boolean; videoOptIn: boolean; stream: MediaStream | null }) => void;
  onSendMessage: (text: string) => Promise<void> | void;
  onDeleteMessage?: (messageId: string) => void;
  onTogglePinMessage?: (messageId: string) => void;
  onSetWatchVideo: (parsed: { videoId: string; embedUrl: string; startSeconds: number; rawUrl: string }) => void;
  onClearWatchVideo?: () => void;
  onAddVideoComment: (payload: { videoId: string; text: string; timestampSeconds?: number }) => Promise<void> | void;
  onToggleBlockUser: (userId: string) => void;
  onSubmitReport: (report: ReportSubmission) => Promise<void> | void;
  onHostChangeMode?: (mode: StudyRoomMode) => void;
  onHostToggleLock?: () => void;
  onHostMuteParticipant?: (participantId: string) => void;
  onHostRemoveParticipant?: (participantId: string) => void;
  onHostEndRoom?: () => void;
}

type RoomPanelTab = 'stage' | 'chat' | 'watch';

function formatSecs(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function ConnectRoomView({
  room,
  currentUserId,
  messages,
  videoComments,
  memberProfiles,
  blockedUserIds,
  onLeaveRoom,
  onUpdateLocalMedia,
  onSendMessage,
  onDeleteMessage,
  onTogglePinMessage,
  onSetWatchVideo,
  onClearWatchVideo,
  onAddVideoComment,
  onToggleBlockUser,
  onSubmitReport,
  onHostChangeMode,
  onHostToggleLock,
  onHostMuteParticipant,
  onHostRemoveParticipant,
  onHostEndRoom,
}: ConnectRoomViewProps) {
  const [panelTab, setPanelTab] = useState<RoomPanelTab>('stage');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'participant' | 'message' | 'comment';
    targetId: string;
    targetName?: string;
  } | null>(null);

  // Per-participant local controls (strictly client-side)
  const [mutedIds, setMutedIds] = useState<Record<string, boolean>>({});
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [hiddenVideoIds, setHiddenVideoIds] = useState<Record<string, boolean>>({});

  // Opt-in media state (strictly OFF until explicit opt-in)
  const [localAudioOptIn, setLocalAudioOptIn] = useState(false);
  const [localVideoOptIn, setLocalVideoOptIn] = useState(false);
  const localStreamRef = useRef<MediaStream | null>(null);

  // Chat & Watch inputs
  const [chatText, setChatText] = useState('');
  const [ytInput, setYtInput] = useState('');
  const [ytError, setYtError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentMinuteMark, setCommentMinuteMark] = useState('');

  const viewerIsHost = room.hostId === currentUserId;
  const blockedSet = new Set(blockedUserIds);

  const stopLocalStream = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLocalStream();
    };
  }, []);

  // Automatically force local mic OFF if host switches room to Silent
  useEffect(() => {
    if (room.mode === 'silent' && localAudioOptIn) {
      setLocalAudioOptIn(false);
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
        t.stop();
      });
      if (!localVideoOptIn) {
        stopLocalStream();
      }
      onUpdateLocalMedia({
        audioOptIn: false,
        videoOptIn: localVideoOptIn,
        stream: localVideoOptIn ? localStreamRef.current : null,
      });
    }
  }, [room.mode, localAudioOptIn, localVideoOptIn, onUpdateLocalMedia]);

  const handleConfirmMedia = (res: { audioOptIn: boolean; videoOptIn: boolean; stream: MediaStream | null }) => {
    if (localStreamRef.current && localStreamRef.current !== res.stream) {
      stopLocalStream();
    }
    localStreamRef.current = res.stream;
    setLocalAudioOptIn(res.audioOptIn);
    setLocalVideoOptIn(res.videoOptIn);
    setPreviewOpen(false);
    onUpdateLocalMedia(res);
  };

  const handleTurnOffAllMedia = () => {
    stopLocalStream();
    setLocalAudioOptIn(false);
    setLocalVideoOptIn(false);
    onUpdateLocalMedia({ audioOptIn: false, videoOptIn: false, stream: null });
  };

  const handleLeave = () => {
    stopLocalStream();
    onLeaveRoom();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    setChatText('');
    await onSendMessage(clean);
  };

  const handleLoadYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseYouTubeUrl(ytInput);
    if ('reason' in res) {
      setYtError(res.reason);
      return;
    }
    setYtError(null);
    setYtInput('');
    onSetWatchVideo({
      videoId: res.videoId,
      embedUrl: res.embedUrl,
      startSeconds: res.startSeconds,
      rawUrl: res.canonicalWatchUrl,
    });
  };

  const handleSubmitVideoComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room.watchTogether?.videoId) return;
    const clean = commentText.trim();
    if (!clean) return;
    const parsedSecs = commentMinuteMark.trim() ? Number.parseInt(commentMinuteMark.trim(), 10) : undefined;
    setCommentText('');
    setCommentMinuteMark('');
    await onAddVideoComment({
      videoId: room.watchTogether.videoId,
      text: clean,
      timestampSeconds: Number.isFinite(parsedSecs) ? Math.max(0, parsedSecs!) : undefined,
    });
  };

  const inspectedProfile = inspectedUserId ? memberProfiles[inspectedUserId] ?? null : null;

  return (
    <div className="co-shell">
      {/* Top Bar */}
      <header className="co-header">
        <button type="button" onClick={handleLeave} className="co-btn co-icon-btn" aria-label="Leave study room">
          <ChevronLeft size={20} aria-hidden="true" />
        </button>

        <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
            {room.isLocked && <Lock size={14} style={{ color: 'var(--co-copper)' }} aria-label="Room locked" />}
            <h1
              style={{
                margin: 0,
                fontSize: '1.05rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {room.groupName}
            </h1>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--co-copper-soft)' }}>
            {room.mode.charAt(0).toUpperCase() + room.mode.slice(1)} room · {room.participants.length} active
          </div>
        </div>

        {viewerIsHost ? (
          <button
            type="button"
            onClick={() => setHostMenuOpen((p) => !p)}
            aria-expanded={hostMenuOpen}
            className="co-btn co-icon-btn"
            aria-label="Host controls"
          >
            <Shield size={18} style={{ color: 'var(--co-copper)' }} aria-hidden="true" />
          </button>
        ) : (
          <div style={{ width: 40 }} aria-hidden="true" />
        )}
      </header>

      {/* Host Controls Panel */}
      {viewerIsHost && hostMenuOpen && (
        <section className="co-card" aria-label="Host controls" style={{ padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--co-copper-soft)', marginBottom: 8 }}>
            Host Controls
          </div>
          <div className="co-segmented" style={{ marginBottom: 10 }}>
            {(['silent', 'discussion', 'pomodoro'] as StudyRoomMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onHostChangeMode?.(m)}
                className={`co-btn co-seg-item ${room.mode === m ? 'co-seg-item--active' : ''}`}
              >
                {m.charAt(0).toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onHostToggleLock} className="co-btn co-pill" style={{ flex: 1 }}>
              {room.isLocked ? <Unlock size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
              <span>{room.isLocked ? 'Unlock Room' : 'Lock Room'}</span>
            </button>
            {onHostEndRoom && (
              <button
                type="button"
                onClick={() => {
                  stopLocalStream();
                  onHostEndRoom();
                }}
                className="co-btn co-pill"
                style={{
                  flex: 1,
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                  color: '#fca5a5',
                }}
              >
                End Session
              </button>
            )}
          </div>
        </section>
      )}

      {/* Pomodoro Sync Strip */}
      {room.mode === 'pomodoro' && room.pomodoro && (
        <div
          className="co-card"
          style={{
            padding: '10px 14px',
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', fontWeight: 600 }}>
            <Timer size={16} style={{ color: 'var(--co-copper)' }} aria-hidden="true" />
            <span>
              {room.pomodoro.phase === 'focus' ? 'Focus' : 'Break'} · Round {room.pomodoro.round}/{room.pomodoro.totalRounds}
            </span>
          </span>
          <span className="co-tabular" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--co-copper-soft)' }}>
            {formatSecs(room.pomodoro.remainingSeconds)}
          </span>
        </div>
      )}

      {/* WebRTC Opt-In Controls */}
      <div
        className="co-card"
        style={{
          padding: '10px 12px',
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--co-text-muted)' }}>
          {localAudioOptIn ? <Mic size={14} style={{ color: 'var(--co-copper)' }} aria-hidden="true" /> : <MicOff size={14} aria-hidden="true" />}
          {localVideoOptIn ? <Video size={14} style={{ color: 'var(--co-copper)' }} aria-hidden="true" /> : <VideoOff size={14} aria-hidden="true" />}
          <span>
            {localAudioOptIn || localVideoOptIn
              ? 'Opted in'
              : room.mode === 'silent'
              ? 'Silent mode (audio locked)'
              : 'Mic & cam off'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" onClick={() => setPreviewOpen(true)} className="co-btn co-pill co-copper-cta" style={{ minHeight: 34, padding: '0 12px', fontSize: '0.8rem' }}>
            <Camera size={14} aria-hidden="true" />
            <span>Preview & Opt-in</span>
          </button>
          {(localAudioOptIn || localVideoOptIn) && (
            <button type="button" onClick={handleTurnOffAllMedia} className="co-btn co-pill" style={{ minHeight: 34, padding: '0 10px', fontSize: '0.78rem' }}>
              <VolumeX size={13} aria-hidden="true" />
              <span>Off</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-view Switcher: Stage | Chat | Watch */}
      <div className="co-segmented" role="tablist" aria-label="Room sections" style={{ marginBottom: 14 }}>
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'stage'}
          onClick={() => setPanelTab('stage')}
          className={`co-btn co-seg-item ${panelTab === 'stage' ? 'co-seg-item--active' : ''}`}
        >
          <Users size={14} aria-hidden="true" />
          <span>Room ({room.participants.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'chat'}
          onClick={() => setPanelTab('chat')}
          className={`co-btn co-seg-item ${panelTab === 'chat' ? 'co-seg-item--active' : ''}`}
        >
          <MessageSquare size={14} aria-hidden="true" />
          <span>Chat ({messages.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'watch'}
          onClick={() => setPanelTab('watch')}
          className={`co-btn co-seg-item ${panelTab === 'watch' ? 'co-seg-item--active' : ''}`}
        >
          <PlaySquare size={14} aria-hidden="true" />
          <span>Watch</span>
        </button>
      </div>

      {/* Panel 1: Participants Stage */}
      {panelTab === 'stage' && (
        <section aria-label="Room participants">
          {room.participants.length === 0 ? (
            <div className="co-card" style={{ padding: 24, textAlign: 'center', color: 'var(--co-text-muted)' }}>
              No one else is in this room yet.
            </div>
          ) : (
            <div className="co-participants-grid">
              {room.participants.map((p) => (
                <div key={p.id} style={{ display: 'contents' }}>
                  <RemoteParticipantTile
                    participant={p}
                    isSelf={p.id === currentUserId}
                    viewerIsHost={viewerIsHost}
                    localMuted={Boolean(mutedIds[p.id])}
                    localVolume={volumes[p.id] ?? 1}
                    localVideoHidden={Boolean(hiddenVideoIds[p.id])}
                    isBlocked={blockedSet.has(p.id)}
                    onToggleLocalMute={(id) => setMutedIds((prev) => ({ ...prev, [id]: !prev[id] }))}
                    onChangeLocalVolume={(id, vol) => {
                      setVolumes((prev) => ({ ...prev, [id]: vol }));
                      if (vol > 0 && mutedIds[id]) {
                        setMutedIds((prev) => ({ ...prev, [id]: false }));
                      }
                    }}
                    onToggleLocalHideVideo={(id) => setHiddenVideoIds((prev) => ({ ...prev, [id]: !prev[id] }))}
                    onInspectProfile={(id) => setInspectedUserId(id)}
                    onBlockParticipant={(id) => onToggleBlockUser(id)}
                    onReportParticipant={(id) =>
                      setReportTarget({ targetType: 'participant', targetId: id, targetName: p.name })
                    }
                    onHostMuteParticipant={onHostMuteParticipant}
                    onHostRemoveParticipant={onHostRemoveParticipant}
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Panel 2: Group Chat */}
      {panelTab === 'chat' && (
        <section className="co-card" aria-label="Group chat" style={{ padding: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto', marginBottom: 12 }}>
            {messages.filter((m) => !blockedSet.has(m.senderId)).length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--co-text-muted)', fontSize: '0.86rem' }}>
                No messages yet. Say hello to your study group.
              </div>
            ) : (
              messages
                .filter((m) => !blockedSet.has(m.senderId))
                .map((msg) => {
                  const yt = extractYouTubeFromText(msg.youtubeUrl || msg.text);
                  return (
                    <div
                      key={msg.id}
                      style={{
                        padding: 10,
                        borderRadius: 14,
                        background: msg.isPinned ? 'rgba(197, 139, 103, 0.14)' : 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(197, 139, 103, 0.14)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                        <button
                          type="button"
                          onClick={() => setInspectedUserId(msg.senderId)}
                          className="co-btn"
                          style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--co-copper-soft)' }}
                        >
                          {msg.senderName}
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--co-text-muted)' }}>{msg.createdAtLabel}</span>
                          {(viewerIsHost || msg.senderId === currentUserId) && onTogglePinMessage && (
                            <button
                              type="button"
                              onClick={() => onTogglePinMessage(msg.id)}
                              className="co-btn"
                              aria-label="Pin message"
                              style={{ color: msg.isPinned ? 'var(--co-copper)' : 'var(--co-text-muted)' }}
                            >
                              <Pin size={13} aria-hidden="true" />
                            </button>
                          )}
                          {(viewerIsHost || msg.senderId === currentUserId) && onDeleteMessage && (
                            <button
                              type="button"
                              onClick={() => onDeleteMessage(msg.id)}
                              className="co-btn"
                              aria-label="Delete message"
                              style={{ color: 'var(--co-text-muted)' }}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          )}
                          {msg.senderId !== currentUserId && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  targetType: 'message',
                                  targetId: msg.id,
                                  targetName: msg.senderName,
                                })
                              }
                              className="co-btn"
                              style={{ fontSize: '0.72rem', color: 'var(--co-text-muted)' }}
                            >
                              Report
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ fontSize: '0.88rem', lineHeight: 1.4, wordBreak: 'break-word' }}>{msg.text}</div>

                      {yt && (
                        <button
                          type="button"
                          onClick={() => {
                            onSetWatchVideo({
                              videoId: yt.videoId,
                              embedUrl: yt.embedUrl,
                              startSeconds: yt.startSeconds,
                              rawUrl: yt.canonicalWatchUrl,
                            });
                            setPanelTab('watch');
                          }}
                          className="co-btn co-pill"
                          style={{ marginTop: 8, minHeight: 32, padding: '0 10px', fontSize: '0.76rem' }}
                        >
                          <PlaySquare size={13} aria-hidden="true" />
                          <span>Open in Watch Together</span>
                        </button>
                      )}
                    </div>
                  );
                })
            )}
          </div>

          <form onSubmit={handleSendChat} style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={800}
              placeholder="Message your group..."
              className="co-input"
              aria-label="Group chat message"
            />
            <button type="submit" className="co-btn co-icon-btn co-copper-cta" aria-label="Send message">
              <Send size={16} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      {/* Panel 3: YouTube Watch Together + Streak Comments */}
      {panelTab === 'watch' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label="Watch together">
          <form onSubmit={handleLoadYouTube} className="co-card" style={{ padding: 12 }}>
            <label htmlFor="co-yt-url" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 6 }}>
              Share YouTube Study Video
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="co-yt-url"
                type="url"
                value={ytInput}
                onChange={(e) => {
                  setYtInput(e.target.value);
                  if (ytError) setYtError(null);
                }}
                placeholder="https://youtube.com/watch?v=..."
                className="co-input"
              />
              <button type="submit" className="co-btn co-pill co-copper-cta">
                Load
              </button>
            </div>
            {ytError && (
              <div role="alert" style={{ marginTop: 6, fontSize: '0.78rem', color: '#fca5a5' }}>
                {ytError}
              </div>
            )}
          </form>

          {room.watchTogether ? (
            <div className="co-card" style={{ overflow: 'hidden' }}>
              <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#000' }}>
                <iframe
                  title="Shared study video"
                  src={room.watchTogether.embedUrl}
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', height: '100%', border: 0 }}
                />
              </div>
              <div style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--co-text-muted)' }}>
                  {room.watchTogether.sharedByName ? `Shared by ${room.watchTogether.sharedByName}` : 'Synced YouTube watch'}
                </span>
                {viewerIsHost && onClearWatchVideo && (
                  <button type="button" onClick={onClearWatchVideo} className="co-btn co-pill" style={{ minHeight: 30, fontSize: '0.75rem' }}>
                    Clear
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="co-card" style={{ padding: 20, textAlign: 'center', color: 'var(--co-text-muted)', fontSize: '0.86rem' }}>
              Paste a valid YouTube link above to watch together with Streak comments.
            </div>
          )}

          {/* Streak Comments */}
          <div className="co-card" style={{ padding: 12 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700 }}>
              Streak Comments ({videoComments.length})
            </h2>

            {room.watchTogether && (
              <form onSubmit={handleSubmitVideoComment} style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={commentMinuteMark}
                  onChange={(e) => setCommentMinuteMark(e.target.value)}
                  placeholder="Sec"
                  className="co-input"
                  style={{ width: 68 }}
                  aria-label="Video timestamp in seconds"
                />
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  maxLength={400}
                  placeholder="Add a Streak study note..."
                  className="co-input"
                  style={{ flex: 1, minWidth: 140 }}
                  aria-label="Streak comment"
                />
                <button type="submit" className="co-btn co-pill co-copper-cta">
                  Post
                </button>
              </form>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {videoComments.filter((c) => !blockedSet.has(c.authorId)).length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--co-text-muted)' }}>
                  No Streak comments on this video yet.
                </div>
              ) : (
                videoComments
                  .filter((c) => !blockedSet.has(c.authorId))
                  .map((comment) => (
                    <div
                      key={comment.id}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(197, 139, 103, 0.14)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--co-copper-soft)' }}>
                          {comment.authorName}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {typeof comment.videoTimestampSeconds === 'number' && (
                            <span className="co-tabular" style={{ fontSize: '0.74rem', color: 'var(--co-copper)' }}>
                              @{formatSecs(comment.videoTimestampSeconds)}
                            </span>
                          )}
                          <span style={{ fontSize: '0.72rem', color: 'var(--co-text-muted)' }}>
                            {comment.createdAtLabel}
                          </span>
                          {comment.authorId !== currentUserId && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  targetType: 'comment',
                                  targetId: comment.id,
                                  targetName: comment.authorName,
                                })
                              }
                              className="co-btn"
                              style={{ fontSize: '0.72rem', color: 'var(--co-text-muted)' }}
                            >
                              Report
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{ fontSize: '0.85rem', lineHeight: 1.4 }}>{comment.text}</div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </section>
      )}

      <CameraPreviewModal
        open={previewOpen}
        roomMode={room.mode}
        initialAudioOptIn={localAudioOptIn}
        initialVideoOptIn={localVideoOptIn}
        onClose={() => setPreviewOpen(false)}
        onConfirmMedia={handleConfirmMedia}
      />

      <MemberProfileSheet
        profile={inspectedProfile}
        isSelf={inspectedProfile?.id === currentUserId}
        onClose={() => setInspectedUserId(null)}
        onBlock={(uid) => {
          onToggleBlockUser(uid);
          setInspectedUserId(null);
        }}
        onReport={(uid, name) => {
          setInspectedUserId(null);
          setReportTarget({ targetType: 'participant', targetId: uid, targetName: name });
        }}
      />

      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={onSubmitReport}
      />
    </div>
  );
}
