import React, { useState } from 'react';
import { Flame, Zap, Target, Clock, CheckCircle2, X, Send } from 'lucide-react';
import { readLocalHabits, readLocalLogs } from '../../lib/habitService';
import { calculateGlobalHabitStreak } from '../../lib/habitEngine';
import { getStoredLifetimeXP } from '../../lib/xpService';
import { getTodayDateKey } from '../../lib/dateUtils';
import { ProgressShareData } from '../../lib/connect/connectTypes';
import { triggerHaptic } from '../../lib/haptics';

interface ShareProgressModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShare: (data: ProgressShareData, customNote?: string) => Promise<void>;
}

export function ShareProgressModal({ isOpen, onClose, onShare }: ShareProgressModalProps) {
  if (!isOpen) return null;

  const todayKey = getTodayDateKey();
  const habits = readLocalHabits();
  const logs = readLocalLogs();
  const streakInfo = calculateGlobalHabitStreak(habits, logs);
  const totalXp = getStoredLifetimeXP();

  // Habits completed today
  const todayCompletedHabits = habits.filter((h) => {
    const log = logs.find((l) => l.habitId === h.id && l.date === todayKey);
    return log && (log.status === 'completed' || (log.progressValue || 0) >= (h.targetValue || 1));
  });

  const [shareType, setShareType] = useState<'streak' | 'habits_summary' | 'xp'>('streak');
  const [customNote, setCustomNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSend = async () => {
    setIsSubmitting(true);
    triggerHaptic('success');

    let payload: ProgressShareData;
    if (shareType === 'streak') {
      payload = {
        type: 'streak_record',
        title: `${streakInfo.currentStreak} Day Consistency Streak! 🔥`,
        detail: customNote.trim() || `Maintained an unbroken daily routine. Target locked and executed.`,
        streak: streakInfo.currentStreak,
        date: todayKey,
      };
    } else if (shareType === 'habits_summary') {
      payload = {
        type: 'habit_completed',
        title: `Completed ${todayCompletedHabits.length}/${habits.length} Habits Today ✅`,
        detail: customNote.trim() || `Crushed daily targets: ${todayCompletedHabits.map((h) => h.name).slice(0, 3).join(', ')}${todayCompletedHabits.length > 3 ? '...' : ''}`,
        streak: streakInfo.currentStreak,
        date: todayKey,
      };
    } else {
      payload = {
        type: 'streak_record',
        title: `${totalXp.toLocaleString()} Lifetime XP Milestones ⚡`,
        detail: customNote.trim() || `Hard work compounding daily into productive discipline.`,
        xpEarned: totalXp,
        streak: streakInfo.currentStreak,
        date: todayKey,
      };
    }

    try {
      await onShare(payload, customNote);
      onClose();
    } catch (err) {
      console.error('Failed to share:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-[32px] bg-[#121622] border border-[#232a3d] p-6 shadow-2xl space-y-5 text-left relative overflow-hidden">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-accent-primary/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary">
              <Flame className="w-5 h-5 fill-accent-primary" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Share Progress</h3>
              <p className="text-xs text-[#8c94a8]">Keep your accountability circle inspired</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-text-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option Cards */}
        <div className="space-y-2">
          {/* 1. Daily Streak */}
          <div
            onClick={() => setShareType('streak')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
              shareType === 'streak'
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-400'
                : 'bg-white/5 border-white/10 text-white hover:bg-white/[0.08]'
            }`}
          >
            <div className="flex items-center gap-3">
              <Flame className="w-5 h-5 fill-amber-400 text-amber-400" />
              <div>
                <p className="font-bold text-sm text-white">Daily Consistency Streak</p>
                <p className="text-xs text-text-muted">{streakInfo.currentStreak} consecutive active days</p>
              </div>
            </div>
            {shareType === 'streak' && <CheckCircle2 className="w-5 h-5 text-amber-400" />}
          </div>

          {/* 2. Today's Habits Summary */}
          <div
            onClick={() => setShareType('habits_summary')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
              shareType === 'habits_summary'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                : 'bg-white/5 border-white/10 text-white hover:bg-white/[0.08]'
            }`}
          >
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="font-bold text-sm text-white">Today's Habits Completed</p>
                <p className="text-xs text-text-muted">{todayCompletedHabits.length} habits done today</p>
              </div>
            </div>
            {shareType === 'habits_summary' && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
          </div>

          {/* 3. XP Record */}
          <div
            onClick={() => setShareType('xp')}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
              shareType === 'xp'
                ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400'
                : 'bg-white/5 border-white/10 text-white hover:bg-white/[0.08]'
            }`}
          >
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-cyan-400" />
              <div>
                <p className="font-bold text-sm text-white">Lifetime Productivity XP</p>
                <p className="text-xs text-text-muted">{totalXp.toLocaleString()} earned discipline points</p>
              </div>
            </div>
            {shareType === 'xp' && <CheckCircle2 className="w-5 h-5 text-cyan-400" />}
          </div>
        </div>

        {/* Custom Motivational Note */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-text-secondary">Add a reflection or note (optional)</label>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="e.g. Completed all mock test sets without distraction!"
            className="w-full bg-[#181d2a] border border-white/10 rounded-2xl px-4 py-2.5 text-xs text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50"
          />
        </div>

        {/* Submit */}
        <button
          onClick={handleSend}
          disabled={isSubmitting}
          className="w-full py-3.5 rounded-2xl bg-accent-primary hover:bg-accent-primary/90 text-black font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(163,230,53,0.3)] cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>Post to Conversation</span>
        </button>
      </div>
    </div>
  );
}
