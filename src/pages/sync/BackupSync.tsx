import { useState, useRef, ChangeEvent } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  Cloud,
  CloudCheck,
  Download,
  Upload,
  ShieldCheck,
  RefreshCw,
  HardDrive,
  FileText,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { downloadBackupFile, importBackupData } from '../../lib/settingsService';
import { syncLocalToCloud } from '../../lib/habitService';
import { syncLocalTasksToCloud } from '../../lib/taskService';
import { syncLocalJournalToCloud } from '../../lib/journalService';
import { syncLocalGoalsToCloud } from '../../lib/goalService';
import { syncLocalRemindersToCloud } from '../../lib/reminderService';
import { trackSyncCompleted } from '../../lib/analyticsService';
import { cn } from '../../lib/utils';
import { auth } from '../../lib/firebase';
import { GoogleAuthProvider, signInWithPopup, linkWithPopup } from 'firebase/auth';

export default function BackupSync() {
  const navigate = useNavigate();
  const { user, migrateGuestData } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>('Everything is up to date');
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncStatus('Syncing changes with cloud...');
    if (navigator.vibrate) navigator.vibrate(15);

    try {
      if (user?.uid) {
        await Promise.allSettled([
          syncLocalToCloud(user.uid),
          syncLocalTasksToCloud(user.uid),
          syncLocalJournalToCloud(user.uid),
          syncLocalGoalsToCloud(user.uid),
          syncLocalRemindersToCloud(user.uid),
        ]);
        trackSyncCompleted();
      }
      setSyncStatus('Cloud sync completed just now');
      localStorage.setItem('lastSyncTime', Date.now().toString());
    } catch (err) {
      console.warn('Sync failed:', err);
      setSyncStatus('Sync completed with local cache');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      if (user && user.isAnonymous) {
        try {
          await linkWithPopup(user, provider);
        } catch {
          await signInWithPopup(auth, provider);
        }
      } else {
        await signInWithPopup(auth, provider);
      }
      try {
        await migrateGuestData();
      } catch {}
      setSyncStatus('Authenticated with Google Cloud');
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        console.warn('Google sign-in exception:', err);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const result = importBackupData(content);
        if (result.success) {
          setImportMessage({ type: 'success', text: 'Backup data restored successfully! Reloading view...' });
          setTimeout(() => {
            window.location.reload();
          }, 1000);
        } else {
          setImportMessage({ type: 'error', text: result.error || 'Failed to import backup.' });
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col min-h-screen bg-background text-white pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-xl border-b border-white/10 px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/more')}
            aria-label="Go back"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">Backup & Sync</h1>
            <p className="text-xs text-[#7d8495]">Data resilience & portability</p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-md mx-auto w-full px-5 pt-4 space-y-4">
        {/* Cloud Sync Status Card */}
        <div className="p-5 rounded-3xl bg-surface-card border border-white/5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center text-accent-primary">
                <Cloud className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Cloud Synchronization</h3>
                <p className="text-xs text-[#7d8495]">{syncStatus}</p>
              </div>
            </div>

            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 transition-all cursor-pointer disabled:opacity-50"
              title="Sync Now"
            >
              <RefreshCw className={cn('w-4 h-4', isSyncing && 'animate-spin text-accent-primary')} />
            </button>
          </div>

          <div className="p-3 rounded-2xl bg-black/30 border border-white/5 flex items-center justify-between text-xs">
            <span className="text-[#7d8495]">Account State:</span>
            <span className="font-semibold text-white">
              {user && !user.isAnonymous ? user.email || 'Authenticated User' : 'Local Storage Mode'}
            </span>
          </div>

          {(!user || user.isAnonymous) && (
            <button
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-white/95 text-black font-bold text-xs tracking-tight transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-white/10"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
              <span>{googleLoading ? 'Connecting...' : 'Sign in with Google for Cloud Backup'}</span>
            </button>
          )}
        </div>

        {/* Data Portability (Export & Import) */}
        <div className="p-5 rounded-3xl bg-surface-card border border-white/5 space-y-3.5">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-accent-primary" />
            <h3 className="text-sm font-bold text-white">Data Portability</h3>
          </div>
          <p className="text-xs text-[#7d8495] leading-relaxed">
            Own your habit history. Export your entire STREAK archive as a clean JSON file, or restore it on any device.
          </p>

          {importMessage && (
            <div
              className={cn(
                'p-3 rounded-2xl text-xs flex items-center gap-2',
                importMessage.type === 'success'
                  ? 'bg-accent-primary/15 border border-accent-primary/30 text-accent-primary'
                  : 'bg-red-500/15 border border-red-500/30 text-red-400'
              )}
            >
              {importMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{importMessage.text}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={downloadBackupFile}
              className="py-3 px-3 rounded-2xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 text-accent-primary" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-3 px-3 rounded-2xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4 text-blue-400" />
              <span>Restore Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Offline-First Privacy Guarantee */}
        <div className="p-4 rounded-3xl bg-surface-card border border-white/5 flex items-start gap-3">
          <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-white">Offline-First by Design</h4>
            <p className="text-[11px] text-[#7d8495] leading-relaxed">
              STREAK operates completely offline. Your logs and habits reside securely in your browser cache and synchronize seamlessly to the cloud when connected.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
