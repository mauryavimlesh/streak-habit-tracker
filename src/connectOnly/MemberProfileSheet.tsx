import React from 'react';
import { Ban, Clock, Flame, Lock, ShieldCheck, X } from 'lucide-react';
import { ConnectUserProfile, redactProfileByPrivacy } from './types';
import './connect-copper.css';

export interface MemberProfileSheetProps {
  profile: ConnectUserProfile | null;
  isSelf?: boolean;
  onClose: () => void;
  onBlock?: (userId: string) => void;
  onReport?: (userId: string, name: string) => void;
}

export function MemberProfileSheet({
  profile,
  isSelf = false,
  onClose,
  onBlock,
  onReport,
}: MemberProfileSheetProps) {
  if (!profile) return null;
  const view = redactProfileByPrivacy(profile, isSelf);

  return (
    <div className="co-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${view.name} study profile`}>
      <div className="co-modal-panel">
        <div className="co-header" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {view.avatarUrl ? (
              <img
                src={view.avatarUrl}
                alt={view.name}
                referrerPolicy="no-referrer"
                style={{ width: 44, height: 44, borderRadius: '9999px', objectFit: 'cover' }}
              />
            ) : (
              <span
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '9999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(197, 139, 103, 0.22)',
                  border: '1px solid rgba(197, 139, 103, 0.35)',
                  fontWeight: 700,
                }}
              >
                {view.name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{view.name}</h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--co-text-muted)' }}>
                {view.username ? `@${view.username} · ` : ''}
                {view.isFocusing ? 'Focusing now' : view.isOnline ? 'Online' : 'Offline'}
              </div>
            </div>
          </div>

          <button type="button" onClick={onClose} className="co-btn co-icon-btn" aria-label="Close profile">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Privacy Notice */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 10px',
            borderRadius: 12,
            background: 'rgba(197, 139, 103, 0.08)',
            border: '1px solid rgba(197, 139, 103, 0.16)',
            fontSize: '0.78rem',
            color: 'var(--co-copper-soft)',
            marginBottom: 12,
          }}
        >
          <ShieldCheck size={15} aria-hidden="true" />
          <span>Shared fields follow {isSelf ? 'your' : `${view.name}'s`} privacy settings.</span>
        </div>

        {/* Subject */}
        <div className="co-card" style={{ padding: 12, marginBottom: 10 }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--co-text-muted)', marginBottom: 4 }}>Current Subject</div>
          {view.subjectLabel !== null ? (
            <div style={{ fontSize: '0.94rem', fontWeight: 600 }}>{view.subjectLabel || 'Unspecified'}</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', color: 'var(--co-text-muted)' }}>
              <Lock size={13} aria-hidden="true" />
              <span>Hidden by privacy settings</span>
            </div>
          )}
        </div>

        {/* Study Duration */}
        <div className="co-card" style={{ padding: 12, marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', color: 'var(--co-text-muted)', marginBottom: 6 }}>
            <Clock size={13} aria-hidden="true" />
            <span>Study Duration</span>
          </div>
          {view.studyMinutesToday !== null ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <div className="co-tabular" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--co-copper-soft)' }}>
                  {view.studyMinutesToday}m
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--co-text-muted)' }}>Today</div>
              </div>
              <div>
                <div className="co-tabular" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--co-copper-soft)' }}>
                  {view.studyMinutesWeek ?? 0}m
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--co-text-muted)' }}>This week</div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', color: 'var(--co-text-muted)' }}>
              <Lock size={13} aria-hidden="true" />
              <span>Duration is private</span>
            </div>
          )}
        </div>

        {/* Consistency */}
        <div className="co-card" style={{ padding: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', color: 'var(--co-text-muted)', marginBottom: 6 }}>
            <Flame size={13} aria-hidden="true" />
            <span>Consistency (14 days)</span>
          </div>
          {view.consistencyPercent !== null && view.recentDaysCompleted !== null ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.88rem' }}>
                <span className="co-tabular" style={{ fontWeight: 700, color: 'var(--co-copper-soft)' }}>
                  {view.consistencyPercent}%
                </span>
                <span className="co-tabular" style={{ color: 'var(--co-text-muted)' }}>
                  {view.streakDays ?? 0}d streak
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(14, minmax(0, 1fr))', gap: 4 }}>
                {view.recentDaysCompleted.slice(-14).map((done, i) => (
                  <span
                    key={i}
                    style={{
                      height: 14,
                      borderRadius: 4,
                      background: done ? 'var(--co-copper)' : 'rgba(255,255,255,0.09)',
                    }}
                  />
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', color: 'var(--co-text-muted)' }}>
              <Lock size={13} aria-hidden="true" />
              <span>Consistency stats are private</span>
            </div>
          )}
        </div>

        {!isSelf && (onBlock || onReport) && (
          <div style={{ display: 'flex', gap: 8 }}>
            {onBlock && (
              <button
                type="button"
                onClick={() => onBlock(view.id)}
                className="co-btn co-pill"
                style={{ flex: 1 }}
              >
                <Ban size={14} aria-hidden="true" />
                <span>Block</span>
              </button>
            )}
            {onReport && (
              <button
                type="button"
                onClick={() => onReport(view.id, view.name)}
                className="co-btn co-pill"
                style={{ flex: 1 }}
              >
                <span>Report</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
