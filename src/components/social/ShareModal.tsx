import React, { useState } from 'react';
import { X, Share2, Copy, Check, Send, Download, Sparkles, Flame, Zap, Award, Trophy } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';

export type ShareCardType = 'streak' | 'xp' | 'momentum' | 'achievement' | 'challenge';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  cardType?: ShareCardType;
  metricValue?: string | number;
  metricLabel?: string;
  achievementTitle?: string;
  challengeTitle?: string;
}

export default function ShareModal({
  isOpen,
  onClose,
  username,
  cardType = 'streak',
  metricValue = '21',
  metricLabel = 'Day Consistency Streak',
  achievementTitle,
  challengeTitle,
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [activeType, setActiveType] = useState<ShareCardType>(cardType);

  if (!isOpen) return null;

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const getCardDetails = () => {
    switch (activeType) {
      case 'streak':
        return {
          badge: 'CONSISTENCY STREAK',
          icon: <Flame className="w-5 h-5 text-amber-400" />,
          value: metricValue,
          label: 'Days Unbroken',
          quote: 'Small actions. Every day. Discipline compound interest in action.',
          color: 'from-amber-500/20 via-[#181d2a] to-[#121622]',
          borderColor: 'border-amber-500/30',
          accentColor: 'text-amber-400',
        };
      case 'xp':
        return {
          badge: 'LIFETIME PROGRESSION',
          icon: <Zap className="w-5 h-5 text-cyan-400" />,
          value: metricValue,
          label: 'Productive XP Earned',
          quote: 'Turning daily focus sessions into lasting behavioral momentum.',
          color: 'from-cyan-500/20 via-[#181d2a] to-[#121622]',
          borderColor: 'border-cyan-500/30',
          accentColor: 'text-cyan-400',
        };
      case 'momentum':
        return {
          badge: "TODAY'S MOMENTUM",
          icon: <Sparkles className="w-5 h-5 text-accent-primary" />,
          value: `${metricValue}%`,
          label: 'Daily Execution Score',
          quote: 'Real progress against today’s scheduled habits, tasks, and goals.',
          color: 'from-accent-primary/20 via-[#181d2a] to-[#121622]',
          borderColor: 'border-accent-primary/30',
          accentColor: 'text-accent-primary',
        };
      case 'achievement':
        return {
          badge: 'ACHIEVEMENT UNLOCKED',
          icon: <Award className="w-5 h-5 text-purple-400" />,
          value: achievementTitle || 'Century of Actions',
          label: 'Mastery Milestone',
          quote: 'A milestone achieved through steady, relentless consistency.',
          color: 'from-purple-500/20 via-[#181d2a] to-[#121622]',
          borderColor: 'border-purple-500/30',
          accentColor: 'text-purple-400',
        };
      case 'challenge':
        return {
          badge: 'COMMUNITY CHALLENGE',
          icon: <Trophy className="w-5 h-5 text-yellow-400" />,
          value: challengeTitle || '7-Day Workout Sprint',
          label: 'Challenge Progress',
          quote: 'Pushing boundaries together with the STREAKLOOP collective.',
          color: 'from-yellow-500/20 via-[#181d2a] to-[#121622]',
          borderColor: 'border-yellow-500/30',
          accentColor: 'text-yellow-400',
        };
    }
  };

  const details = getCardDetails();
  const shareUrl = 'https://streakloop.vercel.app';
  const shareText = `🔥 @${username} on STREAKLOOP: ${details.value} (${details.label})! Build your streak together: ${shareUrl}`;

  const handleNativeShare = async () => {
    triggerHaptic('tap');
    if (navigator.share) {
      try {
        await navigator.share({
          title: `STREAKLOOP Progress — @${username}`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {}
    }
    handleCopyLink();
  };

  const handleCopyLink = () => {
    triggerHaptic('tap');
    navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    triggerHaptic('tap');
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
  };

  const handleTelegram = () => {
    triggerHaptic('tap');
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`, '_blank');
  };

  const handleDownloadPNG = () => {
    triggerHaptic('tap');
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background gradient tuned to card type
      const palettes: Record<ShareCardType, [string, string, string]> = {
        streak: ['#2b170b', '#141722', '#0b0d12'],
        xp: ['#0b2530', '#121826', '#0b0d12'],
        momentum: ['#1a290b', '#121826', '#0b0d12'],
        achievement: ['#241133', '#121826', '#0b0d12'],
        challenge: ['#2c220a', '#121826', '#0b0d12'],
      };
      const accents: Record<ShareCardType, string> = {
        streak: '#f59e0b',
        xp: '#22d3ee',
        momentum: '#a3e635',
        achievement: '#c084fc',
        challenge: '#facc15',
      };
      const [c1, c2, c3] = palettes[activeType];
      const accent = accents[activeType];

      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, c1);
      bg.addColorStop(0.55, c2);
      bg.addColorStop(1, c3);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle ambient radial glow
      const glow = ctx.createRadialGradient(540, 260, 40, 540, 260, 520);
      glow.addColorStop(0, `${accent}33`);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Outer rounded card border
      const pad = 72;
      const cardW = canvas.width - pad * 2;
      const cardH = canvas.height - pad * 2;
      const r = 64;
      ctx.strokeStyle = `${accent}66`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.arcTo(pad + cardW, pad, pad + cardW, pad + cardH, r);
      ctx.arcTo(pad + cardW, pad + cardH, pad, pad + cardH, r);
      ctx.arcTo(pad, pad + cardH, pad, pad, r);
      ctx.arcTo(pad, pad, pad + cardW, pad, r);
      ctx.closePath();
      ctx.stroke();

      // Header brand + date
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 40px system-ui, -apple-system, sans-serif';
      ctx.fillText('STREAKLOOP', pad + 64, pad + 110);

      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '500 28px system-ui, -apple-system, sans-serif';
      const dateW = ctx.measureText(todayFormatted).width;
      ctx.fillText(todayFormatted, pad + cardW - 64 - dateW, pad + 108);

      // Username badge
      const handleText = `@${username}`;
      ctx.font = '600 32px system-ui, -apple-system, sans-serif';
      const badgeW = ctx.measureText(handleText).width + 64;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(pad + 64, pad + 170, badgeW, 64, 32);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(handleText, pad + 96, pad + 213);

      // Main metric
      ctx.fillStyle = accent;
      ctx.font = '700 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(details.badge, pad + 64, 520);

      ctx.fillStyle = '#ffffff';
      const valStr = String(details.value);
      const valFontSize = valStr.length > 10 ? 86 : 168;
      ctx.font = `900 ${valFontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(valStr, pad + 64, 680);

      ctx.fillStyle = accent;
      ctx.font = '700 40px system-ui, -apple-system, sans-serif';
      ctx.fillText(details.label.toUpperCase(), pad + 64, 760);

      // Divider
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad + 64, 900);
      ctx.lineTo(pad + cardW - 64, 900);
      ctx.stroke();

      // Quote (wrapped simply)
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = 'italic 36px system-ui, -apple-system, sans-serif';
      const words = `"${details.quote}"`.split(' ');
      let line = '';
      let y = 980;
      const maxW = cardW - 128;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxW) {
          ctx.fillText(line, pad + 64, y);
          line = word;
          y += 52;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, pad + 64, y);

      // Footer
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '500 28px system-ui, -apple-system, sans-serif';
      ctx.fillText('Small actions. Every day.', pad + 64, pad + cardH - 72);
      const urlText = 'streakloop.vercel.app';
      const urlW = ctx.measureText(urlText).width;
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillText(urlText, pad + cardW - 64 - urlW, pad + cardH - 72);

      const link = document.createElement('a');
      link.download = `streakloop-${activeType}-${username || 'card'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Could not generate share PNG:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-[32px] bg-[#0e121a] border border-[#212738] p-5 shadow-2xl relative text-center">
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close share modal"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-text-secondary hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h3 className="text-base font-semibold text-white tracking-tight mb-3">
          Share Your Progress
        </h3>

        {/* Type selector tabs */}
        <div className="flex items-center justify-center gap-1.5 p-1 bg-white/[0.04] border border-white/5 rounded-2xl mb-4 overflow-x-auto">
          {(['streak', 'xp', 'momentum'] as ShareCardType[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                triggerHaptic('tap');
                setActiveType(t);
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all capitalize cursor-pointer ${
                activeType === t
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Premium Visual Share Card */}
        <div
          id="streakloop-share-card"
          className={`p-6 rounded-[28px] bg-gradient-to-b ${details.color} border ${details.borderColor} shadow-xl relative text-left overflow-hidden mb-5`}
        >
          {/* Subtle Grid Ambient Overlay */}
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:12px_12px] opacity-60 pointer-events-none" />

          {/* Card Header */}
          <div className="flex items-center justify-between relative z-10 mb-5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-white font-bold text-[10px]">
                S
              </div>
              <span className="text-[12px] font-bold text-white tracking-wider">
                STREAKLOOP
              </span>
            </div>
            <span className="text-[10px] font-medium text-white/50 tracking-tight">
              {todayFormatted}
            </span>
          </div>

          {/* User Badge */}
          <div className="relative z-10 mb-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-white/90">
            {details.icon}
            <span>@{username}</span>
          </div>

          {/* Primary Metric */}
          <div className="relative z-10 my-2">
            <div className="text-[40px] font-black text-white leading-none tracking-tight">
              {details.value}
            </div>
            <p className={`text-xs font-semibold tracking-wide uppercase mt-1 ${details.accentColor}`}>
              {details.label}
            </p>
          </div>

          {/* Quote & Footer */}
          <p className="relative z-10 text-[11px] text-white/60 leading-relaxed mt-4 pt-3 border-t border-white/10 italic">
            "{details.quote}"
          </p>

          <div className="relative z-10 mt-3 flex items-center justify-between text-[9px] text-white/40">
            <span>Small actions. Every day.</span>
            <span className="font-mono">streakloop.vercel.app</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-5 gap-1.5 mb-3">
          <button
            onClick={handleDownloadPNG}
            disabled={downloading}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span className="text-[10px] font-semibold">PNG</span>
          </button>

          <button
            onClick={handleNativeShare}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 text-accent-primary hover:bg-accent-primary/20 transition-all cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span className="text-[10px] font-semibold">Share</span>
          </button>

          <button
            onClick={handleWhatsApp}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#25D366]/10 border border-[#25D366]/25 text-[#25D366] hover:bg-[#25D366]/20 transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="text-[10px] font-semibold">WhatsApp</span>
          </button>

          <button
            onClick={handleTelegram}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-[#0088cc]/10 border border-[#0088cc]/25 text-[#0088cc] hover:bg-[#0088cc]/20 transition-all cursor-pointer"
          >
            <Send className="w-4 h-4 -rotate-45" />
            <span className="text-[10px] font-semibold">Telegram</span>
          </button>

          <button
            onClick={handleCopyLink}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl bg-white/5 border border-white/10 text-white/90 hover:bg-white/10 transition-all cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-accent-primary" /> : <Copy className="w-4 h-4" />}
            <span className="text-[10px] font-semibold">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2 text-[11px] text-[#7d8495] hover:text-white transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
