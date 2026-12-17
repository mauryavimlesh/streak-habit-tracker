import React from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { SEO } from '../../components/seo/SEO';
import { GUIDE_SOCIAL_REGISTRY } from '../../lib/seo/socialMetadata';
import { PublicHeader } from '../../components/public/PublicHeader';
import { PublicFooter } from '../../components/public/PublicFooter';
import { Calendar as CalendarIcon, ArrowRight, Clock, CheckCircle2, Flame, Layers } from 'lucide-react';

export default function CalendarGuide() {
  const { user, profile, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const isAuthenticated = Boolean(user || profile?.isGuest);

  const handleStart = () => {
    if (isAuthenticated) {
      navigate('/calendar');
    } else {
      continueAsGuest();
      navigate('/calendar');
    }
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://streakloop.vercel.app/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Calendar & Routine Planner',
        item: 'https://streakloop.vercel.app/calendar',
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#0d0e12] text-white flex flex-col selection:bg-accent-primary selection:text-black">
      <SEO
        path="/calendar"
        socialConfig={GUIDE_SOCIAL_REGISTRY['/calendar']}
        schema={breadcrumbSchema}
      />

      <PublicHeader />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-12">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="text-xs text-text-muted flex items-center gap-2">
          <Link to="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <span className="text-accent-primary">Calendar</span>
        </nav>

        {/* Hero Header */}
        <header className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-xs font-semibold text-accent-primary">
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Time-Blocked Execution</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            Calendar &amp; Daily Routine Planner
          </h1>
          <p className="text-base sm:text-lg text-text-secondary leading-relaxed max-w-2xl">
            Bridge your long-term roadmap with daily time slots. STREAKLOOP unites recurring habits, scheduled tasks, and milestone targets in an interactive weekly and monthly view.
          </p>
        </header>

        {/* CTA Banner */}
        <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Plan your daily schedule</h2>
            <p className="text-xs text-text-secondary">Try Guest Mode with offline persistence. No account required.</p>
          </div>
          <button
            onClick={handleStart}
            className="px-6 py-3 bg-accent-primary text-black font-bold rounded-xl hover:bg-accent-primary/90 transition-all flex items-center gap-2 text-sm shrink-0 cursor-pointer shadow-[0_0_20px_rgba(163,230,53,0.3)]"
          >
            <span>{isAuthenticated ? 'Open My Calendar' : 'Launch Calendar Free'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Informative Content Sections */}
        <section className="space-y-8 pt-4">
          <article className="space-y-3">
            <h2 className="text-2xl font-bold text-white">Timeboxing Daily Routines &amp; Habit Schedules</h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              When intentions are tied to specific calendar dates and time slots, execution rates increase dramatically. STREAKLOOP lets you toggle between a responsive 7-day week strip and a high-altitude monthly calendar with a single intuitive swipe or tap.
            </p>
          </article>

          <article className="space-y-3">
            <h2 className="text-2xl font-bold text-white">Syncing Daily Tasks with Milestone Goals</h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Every day's view on STREAKLOOP calculates a real-time consistency score based on your scheduled tasks, completed habits, focus sessions, and journal entries for that date.
            </p>
            <ul className="space-y-2 text-sm text-text-secondary list-disc pl-5">
              <li><strong className="text-white">Week Strip &amp; Month Views:</strong> Fluid swipe gestures to expand from focused daily schedule to 30-day overview.</li>
              <li><strong className="text-white">Unified Task Scheduling:</strong> Assign specific priorities, quantities, and reminder times to scheduled items.</li>
              <li><strong className="text-white">Offline-First Synchronization:</strong> All calendar scheduling updates write to your local storage instantly.</li>
            </ul>
          </article>

          <article className="space-y-3">
            <h2 className="text-2xl font-bold text-white">Daily Execution Timeline</h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Review your completed logs, total deep work minutes, and reflection notes alongside pending checklist items for any past, current, or future date.
            </p>
          </article>
        </section>

        {/* Connected Features */}
        <section className="p-6 rounded-2xl bg-[#12141a] border border-white/5 space-y-4">
          <h3 className="text-sm uppercase tracking-wider font-semibold text-text-muted">Connected Features</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <Link to="/tasks" className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors block">
              <span className="font-semibold text-white block">Task Manager</span>
              <span className="text-xs text-text-secondary">Organize daily checklists</span>
            </Link>
            <Link to="/habits" className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors block">
              <span className="font-semibold text-white block">Habit Tracker</span>
              <span className="text-xs text-text-secondary">Track recurring daily habits</span>
            </Link>
            <Link to="/analytics" className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors block">
              <span className="font-semibold text-white block">Consistency Heatmap</span>
              <span className="text-xs text-text-secondary">View 30-day streak metrics</span>
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
