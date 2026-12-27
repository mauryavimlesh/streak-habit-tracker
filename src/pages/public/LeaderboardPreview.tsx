import { useNavigate } from 'react-router';
import { Trophy, Flame, Users, School, ArrowRight, ChevronLeft, Zap } from 'lucide-react';
import { SEO } from '../../components/seo/SEO';

const LEAGUES = [
  {
    name: 'Global Standings',
    desc: 'Compete on all-time XP or weekly Focus XP with builders around the world.',
    icon: Trophy,
    accent: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
  },
  {
    name: 'College Battles',
    desc: 'Add your shared campus code and climb your college leaderboard together.',
    icon: School,
    accent: 'text-orange-400 bg-orange-500/15 border-orange-500/30',
  },
  {
    name: 'Friends & Duos',
    desc: 'Stay accountable with live study rooms, Focus Battles, and habit sprints.',
    icon: Users,
    accent: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
  },
];

const PREVIEW_RANKS = [
  { rank: 1, label: 'Gold League', note: 'Weekly Focus XP leaders', badge: 'Top 10%', color: 'text-amber-300' },
  { rank: 2, label: 'Silver League', note: 'Consistent daily builders', badge: 'Rising', color: 'text-slate-300' },
  { rank: 3, label: 'Bronze League', note: 'Start with 1 focus session', badge: 'Open', color: 'text-orange-300' },
];

export default function LeaderboardPreview() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#0d0e12] text-white px-5 py-6 pb-20">
      <SEO
        title="Weekly Leaderboard & Campus Battles — STREAKLOOP"
        description="Compete on weekly Focus XP, challenge friends to Focus Battles, and climb your college leaderboard on STREAKLOOP."
        path="/leaderboard"
      />
      <div className="max-w-lg mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to home"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold tracking-[0.2em] text-amber-400/90 uppercase">
            STREAKLOOP Leagues
          </span>
          <div className="w-9" />
        </header>

        <section className="rounded-[28px] border border-amber-500/25 bg-gradient-to-br from-[#2b170b] via-[#171214] to-[#0e1017] p-6 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-semibold">
            <Flame className="w-3.5 h-3.5" />
            <span>Preview Mode · Live Rankings Inside</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight leading-tight">
            Climb the weekly Focus &amp; Habit Leaderboard.
          </h1>
          <p className="text-sm text-white/70 leading-relaxed">
            Every completed habit earns +10 XP and every full focus minute adds +1 Focus XP. Sign in free to claim your @handle and compete globally, with friends, or with your college.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigate('/login?tab=signup&redirect=%2Fsocial%3Ftab%3Drankings')}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-bold text-sm py-3 px-4 transition-all cursor-pointer"
            >
              <span>Claim Your Spot Free</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/login?redirect=%2Fsocial%3Ftab%3Drankings')}
              className="rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm py-3 px-4 transition-colors cursor-pointer"
            >
              Sign in
            </button>
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#8c94a8] px-1">
            League Tiers
          </h2>
          <div className="space-y-2">
            {PREVIEW_RANKS.map((tier) => (
              <div
                key={tier.rank}
                className="flex items-center justify-between p-4 rounded-2xl bg-surface-card border border-white/10"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center font-black text-sm ${tier.color}`}>
                    #{tier.rank}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{tier.label}</p>
                    <p className="text-xs text-[#8c94a8]">{tier.note}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/5 text-white/80">
                  <Zap className="w-3 h-3 text-amber-400" />
                  {tier.badge}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-3">
          {LEAGUES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="flex items-start gap-3.5 p-4 rounded-2xl bg-surface-card border border-white/10"
              >
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{item.name}</h3>
                  <p className="text-xs text-[#8c94a8] mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
