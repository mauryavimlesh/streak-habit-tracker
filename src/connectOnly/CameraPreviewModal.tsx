import React, { useEffect, useRef, useState } from 'react';
import { Camera, Mic, MicOff, Video, VideoOff, X } from 'lucide-react';
import type { StudyRoomMode } from './types';
import './connect-copper.css';

export interface CameraPreviewModalProps {
  open: boolean;
  roomMode: StudyRoomMode;
  initialAudioOptIn?: boolean;
  initialVideoOptIn?: boolean;
  onClose: () => void;
  onConfirmMedia: (result: {
    audioOptIn: boolean;
    videoOptIn: boolean;
    stream: MediaStream | null;
  }) => void;
}

export function CameraPreviewModal({
  open,
  roomMode,
  initialAudioOptIn = false,
  initialVideoOptIn = false,
  onClose,
  onConfirmMedia,
}: CameraPreviewModalProps) {
  const [audioOptIn, setAudioOptIn] = useState(false);
  const [videoOptIn, setVideoOptIn] = useState(false);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const openRef = useRef(open);
  const mountedRef = useRef(true);

  const stopTracks = (stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore cleanup errors
      }
    });
  };

  useEffect(() => {
    openRef.current = open;
    if (!open) {
      stopTracks(streamRef.current);
      streamRef.current = null;
      setPreviewStream(null);
      setAudioOptIn(false);
      setVideoOptIn(false);
      setError(null);
      return;
    }
    setAudioOptIn(roomMode === 'silent' ? false : initialAudioOptIn);
    setVideoOptIn(initialVideoOptIn);
  }, [open, roomMode, initialAudioOptIn, initialVideoOptIn]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopTracks(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = previewStream;
    return () => {
      if (el) el.srcObject = null;
    };
  }, [previewStream]);

  const requestDevices = async (wantAudio: boolean, wantVideo: boolean) => {
    setError(null);
    stopTracks(streamRef.current);
    streamRef.current = null;
    setPreviewStream(null);

    if (!wantAudio && !wantVideo) {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera and microphone preview is not supported in this browser.');
      return;
    }

    setBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: wantAudio,
        video: wantVideo ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } } : false,
      });
      if (!mountedRef.current || !openRef.current) {
        stopTracks(stream);
        return;
      }
      streamRef.current = stream;
      setPreviewStream(stream);
    } catch {
      if (mountedRef.current && openRef.current) {
        setError('Permission denied or media device unavailable.');
        if (wantVideo) setVideoOptIn(false);
        if (wantAudio) setAudioOptIn(false);
      }
    } finally {
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleToggleVideo = async () => {
    const next = !videoOptIn;
    setVideoOptIn(next);
    await requestDevices(audioOptIn, next);
  };

  const handleToggleAudio = async () => {
    if (roomMode === 'silent') return;
    const next = !audioOptIn;
    setAudioOptIn(next);
    await requestDevices(next, videoOptIn);
  };

  const handleConfirm = () => {
    // Hand over stream ownership cleanly without stopping active tracks if kept
    const active = streamRef.current;
    streamRef.current = null;
    onConfirmMedia({
      audioOptIn: roomMode === 'silent' ? false : audioOptIn,
      videoOptIn,
      stream: active,
    });
  };

  const handleCancel = () => {
    stopTracks(streamRef.current);
    streamRef.current = null;
    setPreviewStream(null);
    onClose();
  };

  if (!open) return null;

  return (
    <div className="co-modal-backdrop" role="dialog" aria-modal="true" aria-label="Camera and microphone preview">
      <div className="co-modal-panel">
        <div className="co-header" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Camera size={18} style={{ color: 'var(--co-copper)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Media Preview</h2>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="co-btn co-icon-btn"
            aria-label="Close media preview"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--co-text-muted)' }}>
          Camera and microphone stay off until you explicitly turn them on.
          {roomMode === 'silent' ? ' Microphone is locked off in Silent room mode.' : ''}
        </p>

        <div
          style={{
            position: 'relative',
            aspectRatio: '16 / 9',
            borderRadius: 16,
            overflow: 'hidden',
            background: '#0a0807',
            border: '1px solid var(--co-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 12,
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: 'scaleX(-1)',
              display: videoOptIn && previewStream ? 'block' : 'none',
            }}
          />
          {(!videoOptIn || !previewStream) && (
            <div style={{ textAlign: 'center', color: 'var(--co-text-muted)', fontSize: '0.84rem' }}>
              <VideoOff size={24} style={{ marginBottom: 6, opacity: 0.7 }} aria-hidden="true" />
              <div>{busy ? 'Starting preview...' : 'Camera off'}</div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              marginBottom: 10,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fecaca',
              fontSize: '0.8rem',
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            disabled={roomMode === 'silent' || busy}
            onClick={handleToggleAudio}
            aria-pressed={audioOptIn}
            className={`co-btn co-pill ${audioOptIn ? 'co-copper-cta' : ''}`}
            style={{ flex: 1, opacity: roomMode === 'silent' ? 0.45 : 1 }}
          >
            {audioOptIn ? <Mic size={15} aria-hidden="true" /> : <MicOff size={15} aria-hidden="true" />}
            <span>{audioOptIn ? 'Mic On' : 'Mic Off'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleToggleVideo}
            aria-pressed={videoOptIn}
            className={`co-btn co-pill ${videoOptIn ? 'co-copper-cta' : ''}`}
            style={{ flex: 1 }}
          >
            {videoOptIn ? <Video size={15} aria-hidden="true" /> : <VideoOff size={15} aria-hidden="true" />}
            <span>{videoOptIn ? 'Camera On' : 'Camera Off'}</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={handleCancel} className="co-btn co-pill" style={{ flex: 1 }}>
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} className="co-btn co-pill co-copper-cta" style={{ flex: 1 }}>
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
