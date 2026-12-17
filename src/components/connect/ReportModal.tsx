import React, { useState } from 'react';
import { ShieldAlert, X, Check, Send } from 'lucide-react';
import { ReportCategory } from '../../lib/connect/connectTypes';
import { submitReport } from '../../lib/connect/privacyService';
import { triggerHaptic } from '../../lib/haptics';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  reporterUid: string;
  targetType: 'user' | 'message' | 'group' | 'call';
  targetId?: string;
  reportedUid?: string;
  reportedUsername?: string;
  onReportSubmitted: (msg: string) => void;
}

const CATEGORIES: { id: ReportCategory; label: string; desc: string }[] = [
  { id: 'harassment', label: 'Harassment & Bullying', desc: 'Disparaging, threatening, or hostile messages' },
  { id: 'spam', label: 'Spam or Unsolicited Promotion', desc: 'Repetitive advertising, bots, or links' },
  { id: 'hate_speech', label: 'Hate Speech & Abuse', desc: 'Attacking individuals based on identity' },
  { id: 'sexual_content', label: 'Explicit or Sexual Content', desc: 'Inappropriate or non-consensual media' },
  { id: 'scam', label: 'Scam or Fraud', desc: 'Phishing, deceptive schemes, or financial fraud' },
  { id: 'impersonation', label: 'Impersonation', desc: 'Pretending to be someone else or official staff' },
  { id: 'other', label: 'Other Safety Concern', desc: 'Any other violation of community guidelines' },
];

export function ReportModal({
  isOpen,
  onClose,
  reporterUid,
  targetType,
  targetId,
  reportedUid,
  reportedUsername,
  onReportSubmitted,
}: ReportModalProps) {
  if (!isOpen) return null;

  const [category, setCategory] = useState<ReportCategory>('harassment');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    triggerHaptic('tap');

    try {
      await submitReport({
        reporterUid,
        reportedUid: reportedUid || 'unknown',
        reportedUsername: reportedUsername || 'unknown',
        targetType,
        targetId,
        category,
        description: description.trim(),
      });

      triggerHaptic('success');
      onReportSubmitted('Report submitted. Our moderation system will review this promptly.');
      onClose();
    } catch (err) {
      console.error('Failed to submit report:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-[32px] bg-[#121622] border border-[#232a3d] p-6 shadow-2xl space-y-5 text-left relative overflow-hidden max-h-[85vh] flex flex-col">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-red-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Report Content</h3>
              <p className="text-xs text-[#8c94a8]">Help keep STREAKLOOP safe & disciplined</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-text-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto flex-1 pr-1">
          <div className="space-y-2">
            <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
              Reason for reporting
            </label>
            <div className="space-y-1.5">
              {CATEGORIES.map((c) => {
                const isSelected = category === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      triggerHaptic('tap');
                      setCategory(c.id);
                    }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-red-500/15 border-red-500/40 text-white'
                        : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-white">{c.label}</p>
                      <p className="text-[11px] text-[#8c94a8]">{c.desc}</p>
                    </div>
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center text-[10px]">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-secondary">Additional details (optional)</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide any context that helps us evaluate this issue..."
              className="w-full bg-[#181d2a] border border-white/10 rounded-2xl p-3 text-xs text-white placeholder:text-text-muted focus:outline-none focus:border-red-500/40 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.3)] cursor-pointer disabled:opacity-50 mt-2"
          >
            <Send className="w-4 h-4" />
            <span>Submit Report</span>
          </button>
        </form>
      </div>
    </div>
  );
}
