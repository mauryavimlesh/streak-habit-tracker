import React, { useState } from 'react';
import { Shield, Eye, Lock, Phone, MessageSquare, Users, Check, X, Flame, Zap } from 'lucide-react';
import { UserPrivacySettings, DEFAULT_PRIVACY_SETTINGS } from '../../lib/connect/connectTypes';
import { updateUserPrivacySettings } from '../../lib/connect/privacyService';
import { triggerHaptic } from '../../lib/haptics';

interface PrivacySettingsModalProps {
  currentUserUid: string;
  initialSettings: UserPrivacySettings;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (settings: UserPrivacySettings) => void;
}

export function PrivacySettingsModal({
  currentUserUid,
  initialSettings,
  isOpen,
  onClose,
  onSaved,
}: PrivacySettingsModalProps) {
  if (!isOpen) return null;

  const [settings, setSettings] = useState<UserPrivacySettings>(initialSettings || DEFAULT_PRIVACY_SETTINGS);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    triggerHaptic('success');
    await updateUserPrivacySettings(currentUserUid, settings);
    onSaved(settings);
    setIsSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-[32px] bg-[#121622] border border-[#232a3d] p-6 shadow-2xl space-y-5 text-left relative overflow-hidden max-h-[85vh] flex flex-col">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-accent-primary/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Privacy & Safety</h3>
              <p className="text-xs text-[#8c94a8]">Control who can reach you and see your metrics</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-text-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options Body */}
        <div className="space-y-4 overflow-y-auto flex-1 pr-1">
          {/* Who can call me */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-accent-primary" />
              <span>Who can call me (Voice & Video)</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanCall: 'friends_only' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanCall === 'friends_only'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Friends Only (Recommended)
              </button>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanCall: 'everyone' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanCall === 'everyone'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Everyone
              </button>
            </div>
          </div>

          {/* Who can message me */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-accent-primary" />
              <span>Who can send direct messages</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanMessage: 'everyone' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanMessage === 'everyone'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Everyone
              </button>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanMessage: 'friends_only' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanMessage === 'friends_only'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Friends Only
              </button>
            </div>
          </div>

          {/* Who can add to groups */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-accent-primary" />
              <span>Who can add me to groups</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanAddToGroups: 'friends_only' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanAddToGroups === 'friends_only'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Friends Only
              </button>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, whoCanAddToGroups: 'everyone' })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  settings.whoCanAddToGroups === 'everyone'
                    ? 'bg-accent-primary/15 border-accent-primary/50 text-accent-primary'
                    : 'bg-white/5 border-white/5 text-text-muted hover:bg-white/10'
                }`}
              >
                Everyone
              </button>
            </div>
          </div>

          {/* Visibility Toggles */}
          <div className="pt-2 border-t border-white/5 space-y-3">
            <h4 className="text-xs font-bold text-text-secondary uppercase tracking-wider">
              Profile Metrics Visibility
            </h4>

            {/* Show Online Status */}
            <div
              onClick={() =>
                setSettings({ ...settings, showOnlineStatus: !settings.showOnlineStatus })
              }
              className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-white">Show Online Indicator</p>
                <p className="text-[11px] text-text-muted">Display green active status when using app</p>
              </div>
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                  settings.showOnlineStatus
                    ? 'bg-accent-primary border-accent-primary text-black'
                    : 'border-white/20'
                }`}
              >
                {settings.showOnlineStatus && <Check className="w-3.5 h-3.5 font-bold" />}
              </div>
            </div>

            {/* Show Consistency Streak */}
            <div
              onClick={() => setSettings({ ...settings, showStreak: !settings.showStreak })}
              className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-white">Show Streak on Profile</p>
                <p className="text-[11px] text-text-muted">Allow friends to view active streak counter</p>
              </div>
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                  settings.showStreak
                    ? 'bg-accent-primary border-accent-primary text-black'
                    : 'border-white/20'
                }`}
              >
                {settings.showStreak && <Check className="w-3.5 h-3.5 font-bold" />}
              </div>
            </div>

            {/* Show XP */}
            <div
              onClick={() => setSettings({ ...settings, showXP: !settings.showXP })}
              className="p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between cursor-pointer"
            >
              <div>
                <p className="text-xs font-bold text-white">Show Lifetime XP</p>
                <p className="text-[11px] text-text-muted">Display discipline score on your public card</p>
              </div>
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                  settings.showXP
                    ? 'bg-accent-primary border-accent-primary text-black'
                    : 'border-white/20'
                }`}
              >
                {settings.showXP && <Check className="w-3.5 h-3.5 font-bold" />}
              </div>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="pt-2 border-t border-white/5 shrink-0">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="w-full py-3.5 rounded-2xl bg-accent-primary hover:bg-accent-primary/90 text-black font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(163,230,53,0.35)] cursor-pointer disabled:opacity-50"
          >
            <span>Save Privacy Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
