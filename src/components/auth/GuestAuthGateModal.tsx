import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Shield, Sparkles, Users, Trophy, Cloud, X, Loader2 } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';
import { signInWithPopup, GoogleAuthProvider, linkWithPopup } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../lib/AuthContext';
import { hasGuestDataToMigrate } from '../../lib/guestMigrationService';

interface GuestAuthGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureName?: string;
}

export default function GuestAuthGateModal({
  isOpen,
  onClose,
  featureName = 'Social & Community',
}: GuestAuthGateModalProps) {
  const navigate = useNavigate();
  const { user, migrateGuestData } = useAuth();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSignIn = () => {
    triggerHaptic('tap');
    onClose();
    navigate('/login');
  };

  const handleSignUp = () => {
    triggerHaptic('tap');
    onClose();
    navigate('/login?tab=signup');
  };

  const handleGoogleSignIn = async () => {
    triggerHaptic('tap');
    setGoogleLoading(true);
    setError(null);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });

      if (user && user.isAnonymous) {
        try {
          await linkWithPopup(user, provider);
        } catch (linkErr: any) {
          if (linkErr.code === 'auth/credential-already-in-use') {
            await signInWithPopup(auth, provider);
          } else {
            throw linkErr;
          }
        }
      } else {
        await signInWithPopup(auth, provider);
      }

      if (hasGuestDataToMigrate()) {
        try {
          await migrateGuestData();
        } catch {}
      }

      triggerHaptic('success');
      onClose();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGoogleLoading(false);
        return;
      }
      if (code === 'auth/popup-blocked') {
        setError('Popup blocked by browser. Please allow popups.');
      } else {
        setError(err.message || 'Google sign-in failed. Please try again.');
      }
      triggerHaptic('warning');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-[28px] bg-[#121620] border border-[#232a3b] p-6 shadow-2xl relative text-center">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-text-secondary hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon */}
        <div className="w-14 h-14 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 flex items-center justify-center mx-auto mb-4 text-accent-primary">
          <Sparkles className="w-7 h-7" />
        </div>

        <h3 className="text-xl font-bold text-white tracking-tight mb-1.5">
          Sign In to STREAK
        </h3>

        <p className="text-xs text-[#8c94a8] leading-relaxed mb-5">
          Securely authenticate with Firebase to unlock {featureName}, persistent Firestore cloud sync, and research tracking across all devices.
        </p>

        {error && (
          <div className="mb-4 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
            {error}
          </div>
        )}

        {/* Value Props */}
        <div className="space-y-2 mb-6 text-left">
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
            <Cloud className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="text-[11px] text-white/90">Persistent Firestore database backup</span>
          </div>
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
            <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-[11px] text-white/90">Multi-device sync & social accountability</span>
          </div>
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-[11px] text-white/90">Habit streaks, XP levels & research notebook</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          {/* Primary One-Click Google Sign-In with Firebase Auth */}
          <button
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-white/90 text-black font-bold text-xs tracking-tight transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2.5 shadow-lg shadow-white/10 disabled:opacity-50"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <div className="flex gap-2">
            <button
              onClick={handleSignUp}
              className="flex-1 py-2.5 px-3 rounded-xl bg-accent-primary hover:opacity-90 text-black font-semibold text-xs tracking-tight transition-all active:scale-[0.98] cursor-pointer"
            >
              Sign Up with Email
            </button>
            <button
              onClick={handleSignIn}
              className="flex-1 py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium text-xs tracking-tight transition-all active:scale-[0.98] cursor-pointer border border-white/10"
            >
              Log In
            </button>
          </div>

          <button
            onClick={onClose}
            className="w-full py-1.5 text-[11px] text-[#7d8495] hover:text-white transition-colors cursor-pointer"
          >
            Continue exploring as Guest
          </button>
        </div>
      </div>
    </div>
  );
}
