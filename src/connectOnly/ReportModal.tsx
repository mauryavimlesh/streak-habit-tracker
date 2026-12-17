import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { ReportCategory, ReportSubmission } from './types';
import './connect-copper.css';

export interface ReportModalProps {
  target: {
    targetType: 'participant' | 'message' | 'comment';
    targetId: string;
    targetName?: string;
  } | null;
  onClose: () => void;
  onSubmit: (submission: ReportSubmission) => Promise<void> | void;
}

const CATEGORIES: Array<{ id: ReportCategory; label: string }> = [
  { id: 'harassment', label: 'Harassment or abuse' },
  { id: 'spam', label: 'Spam or unwanted links' },
  { id: 'inappropriate_media', label: 'Inappropriate audio/video' },
  { id: 'impersonation', label: 'Impersonation' },
  { id: 'other', label: 'Other safety issue' },
];

export function ReportModal({ target, onClose, onSubmit }: ReportModalProps) {
  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        targetType: target.targetType,
        targetId: target.targetId,
        targetName: target.targetName,
        category,
        details: details.trim().slice(0, 500),
      });
      setDetails('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="co-modal-backdrop" role="dialog" aria-modal="true" aria-label="Report abuse">
      <form onSubmit={handleSubmit} className="co-modal-panel">
        <div className="co-header" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flag size={17} style={{ color: 'var(--co-copper)' }} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>
              Report {target.targetName || target.targetType}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="co-btn co-icon-btn" aria-label="Close report dialog">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {CATEGORIES.map((cat) => (
            <label
              key={cat.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 10px',
                borderRadius: 12,
                background: category === cat.id ? 'rgba(197, 139, 103, 0.16)' : 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(197, 139, 103, 0.18)',
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="radio"
                name="reportCategory"
                checked={category === cat.id}
                onChange={() => setCategory(cat.id)}
                style={{ accentColor: '#c58b67' }}
              />
              <span>{cat.label}</span>
            </label>
          ))}
        </div>

        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Optional details for moderation review..."
          className="co-input"
          style={{ marginBottom: 12, resize: 'vertical' }}
        />

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onClose} className="co-btn co-pill" style={{ flex: 1 }}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="co-btn co-pill co-copper-cta"
            style={{ flex: 1 }}
          >
            {submitting ? 'Sending...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
