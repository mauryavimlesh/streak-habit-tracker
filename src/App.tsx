import {clockText,validMinutes,STOPWATCH} from './social/flexible';
import {RequestAlerts} from './social/RequestAlerts';
import {PersonalToday} from './components/PersonalToday';
import {MeetJoin,MeetPage} from './social/MeetJoin';
import {recordLocal,DeviceHistory} from './social/deviceHistory';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { Analytics as VercelAnalytics } from '@vercel/analytics/react';
import { SEO } from './components/seo/SEO';
import { RouteSkeleton } from './components/RouteSkeleton';

// Layouts & Primary Route
import MainLayout from './components/layout/MainLayout';
import Home from './pages/Home';

// App Pages (Lazy Loaded for responsive Suspense chunking)
const Calendar = lazy(() => import('./pages/Calendar'));
const More = lazy(() => import('./pages/More'));
const Login = lazy(() => import('./pages/auth/Login'));
const Onboarding = lazy(() => import('./pages/onboarding/Onboarding'));
const AICoach = lazy(() => import('./pages/AICoach'));
const CreateHabit = lazy(() => import('./pages/habits/CreateHabit'));
const MyHabits = lazy(() => import('./pages/habits/MyHabits'));
const Goals = lazy(() => import('./pages/goals/Goals'));
const GoalDetail = lazy(() => import('./pages/goals/GoalDetail'));
const Analytics = lazy(() => import('./pages/analytics/Analytics'));
const Journal = lazy(() => import('./pages/journal/Journal'));
const Reminders = lazy(() => import('./pages/reminders/Reminders'));
const ThemesAppearance = lazy(() => import('./pages/appearance/ThemesAppearance'));
const BackupSync = lazy(() => import('./pages/sync/BackupSync'));
const Settings = lazy(() => import('./pages/settings/Settings'));
const HelpSupport = lazy(() => import('./pages/support/HelpSupport'));
const Feedback = lazy(() => import('./pages/support/Feedback'));
const Activity = lazy(() => import('./pages/activity/Activity'));
const ActivityHistory = lazy(() => import('./pages/activity/ActivityHistory'));
const Social = lazy(() => import('./pages/Social'));
const InviteLanding = lazy(() => import('./pages/InviteLanding'));

// Public SEO Pages & Guides
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LeaderboardPreview = lazy(() => import('./pages/public/LeaderboardPreview'));
const HabitsGuide = lazy(() => import('./pages/public/HabitsGuide'));
const GoalsGuide = lazy(() => import('./pages/public/GoalsGuide'));
const TasksGuide = lazy(() => import('./pages/public/TasksGuide'));
const FocusTimerGuide = lazy(() => import('./pages/public/FocusTimerGuide'));
const JournalGuide = lazy(() => import('./pages/public/JournalGuide'));
const AnalyticsGuide = lazy(() => import('./pages/public/AnalyticsGuide'));
const AICoachGuide = lazy(() => import('./pages/public/AICoachGuide'));
const AboutPage = lazy(() => import('./pages/public/AboutPage'));
const PrivacyPolicy = lazy(() => import('./pages/public/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/public/TermsOfService'));

import { TimerProvider } from './lib/timer/TimerContext';
import { HabitNotificationEngine } from './components/HabitNotificationEngine';
import { PWAInstallBanner } from './components/pwa/PWAInstallBanner';
import { PWAUpdateToast } from './components/pwa/PWAUpdateToast';
import { OfflineStatusBanner } from './components/pwa/OfflineStatusBanner';
import { SplashScreen } from './components/ui/SplashScreen';

// A quota outage must not grant access to cached account data.
function OfflineFocus() {
  const {user}=useAuth();
  const owner=user?.uid||'guest';
  const [failed,fail]=React.useState(false);
  const [duration,choose]=React.useState(25);
  const [draft,edit]=React.useState('25');
  const save=(end:number,time:number)=>{
    const start=end-duration*60000;
    void recordLocal(owner,start,Math.min(duration*60,(time-start)/1000),'Offline focus').catch(()=>fail(true));
  };
  const [until,setUntil]=React.useState(0);
  const [now,tick]=React.useState(Date.now);
  React.useEffect(()=>{
    if(!until)return;
    const id=setInterval(()=>{
      const time=Date.now();
      tick(time);
      if(time>=until){clearInterval(id);save(until,time)}
    },1000);
    return ()=>clearInterval(id);
  },[until]);
  const left=Math.max(0,Math.ceil((until-now)/1000));
  return <section className="mt-5 border-t border-white/15 pt-4">
    <h2 className="font-semibold">Offline focus</h2>
    <p className="my-2 text-sm text-orange-100">This timer runs on this screen only. No XP or cloud history. Refreshing or retrying ends it.</p>
    {!left&&<div className="flex items-center gap-2 my-3">
      <label>Minutes<input className="block bg-white/10 rounded-xl p-2 w-28" type="number" min="1" max="1440" inputMode="numeric" placeholder="1–1440" value={draft} onChange={e=>edit(e.target.value)}/></label>
      <button className="rounded-full px-4 py-3 bg-white/10" onClick={()=>{
        const start=Date.now();choose(STOPWATCH);tick(start);setUntil(start+STOPWATCH*60000)
      }}>Start stopwatch</button>
    </div>}
    {until>0&&<p className="my-3 text-3xl tabular-nums" role="timer">{left?clockText(duration===STOPWATCH?duration*60-left:left):'Session complete'}</p>}
    <button disabled={!left&&!validMinutes(+draft)} className="rounded-full bg-white/10 px-5 py-3 disabled:opacity-40" onClick={()=>{
      const start=Date.now();
      if(left)save(until,start);
      tick(start);
      if(!left)choose(+draft);
      setUntil(left?0:start+Number(draft)*60000);
    }}>{left?'Stop timer':'Start countdown'}</button>
    {failed&&<p>Could not save on this device.</p>}
    <DeviceHistory owner={owner}/>
  </section>;
}

const BackupLibrary=lazy(()=>import('./social/PublicLibrary').then(m=>({default:m.BackupLibrary})));
function AccountBoundary({ children }: { children: React.ReactNode }) {
  const { user, loading, authState, profileError, retryProfile, logout } = useAuth();
  if (loading) return <RouteSkeleton />;
  const location=useLocation();
  const canStudy=user&&!user.isAnonymous&&/usage limit|unreachable/i.test(profileError||'');
  if(authState==='error'&&canStudy&&location.pathname==='/social'&&new URLSearchParams(location.search).get('tab')==='library')
    return <BackupLibrary uid={user.uid}/>;
  if (authState === 'error') return (
    <main className="min-h-dvh bg-black px-5 py-16 text-white" role="alert">
      <section className="mx-auto max-w-sm rounded-3xl border border-orange-300/20 bg-gradient-to-br from-orange-950 to-neutral-950 p-6">
        <p className="mb-4 text-sm font-semibold text-orange-300">STREAK</p>
        <h1 className="text-xl font-semibold">Today · Offline</h1>
        {canStudy&&<a className="block rounded-2xl my-4 p-4 bg-orange-200 text-black font-semibold" href="/social?tab=library">Global Library · Join study ↗</a>}
        <p className="my-4 text-sm leading-6 text-orange-50/85">{profileError?.includes('usage limit')?'Cloud limit reached. Your local work stays on this device. Try syncing later.':profileError}</p>
        <button className="rounded-full bg-orange-400 px-6 py-3 font-semibold text-black" onClick={retryProfile}>Retry</button>
        <button className="ml-4 p-3" onClick={() => void logout()}>Sign out</button>
      {user&&/usage limit|unreachable/i.test(profileError||'')&&<PersonalToday key={user.uid} uid={user.uid}/>}
      <MeetJoin/>
      <OfflineFocus />
      </section>
    </main>
  );
  return <>{children}</>;
}

function ProtectedRoute({ children, member = false, allowIndex = false }: { children: React.ReactNode; member?: boolean; allowIndex?: boolean }) {
  const { user, profile, onboardingCompleted, loading, isAuthenticated, authState } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <RouteSkeleton />;
  if (authState === 'error') return <AccountBoundary>{null}</AccountBoundary>;
  const query = member ? '?redirect=' + encodeURIComponent(pathname + search) : '';
  if ((member && !isAuthenticated) || (!user && !profile?.isGuest)) {
    return <Navigate to={'/login' + query} replace />;
  }
  if (!onboardingCompleted) return <Navigate to={'/onboarding' + query} replace />;

  const shouldNoindex = !allowIndex || pathname !== '/';

  return (
    <>
      {shouldNoindex && <SEO noindex={true} />}
      {children}
    </>
  );
}

function LeaderboardRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <RouteSkeleton />;
  if (isAuthenticated) return <Navigate to="/social?tab=rankings" replace />;
  return <LeaderboardPreview />;
}

function PublicOrProtected({
  publicComponent: PublicComp,
  protectedComponent: ProtectedComp,
}: {
  publicComponent: React.ComponentType;
  protectedComponent: React.ComponentType;
}) {
  const { user, profile, loading } = useAuth();
  if (loading) {
    return <RouteSkeleton />;
  }

  const isAuthenticated = Boolean(user || profile?.isGuest);
  if (isAuthenticated) {
    return (
      <ProtectedRoute>
        <ProtectedComp />
      </ProtectedRoute>
    );
  }

  return <PublicComp />;
}

function HomeRoute() {
  const { user, profile, loading } = useAuth();
  if (loading) {
    return <RouteSkeleton />;
  }

  const isAuthenticated = Boolean(user || profile?.isGuest);
  if (!isAuthenticated) {
    return <LandingPage />;
  }

  return (
    <ProtectedRoute allowIndex={true}>
      <MainLayout />
    </ProtectedRoute>
  );
}

function AnimatedAppRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {/* GPU-promoted layer with non-blocking slide-fade transition */}
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, x: 8 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -8 }}
        transition={{
          type: 'spring',
          stiffness: 300,
          damping: 30,
        }}
        style={{
          willChange: 'transform',
          backfaceVisibility: 'hidden',
          WebkitBackfaceVisibility: 'hidden',
        }}
        className="w-full min-h-screen"
      >
        <Suspense fallback={<RouteSkeleton />}>
          <Routes location={location}>
            <Route path="/meet" element={<MeetPage/>} />
            {/* Public Authentication & Onboarding */}
            <Route path="/login" element={<Login />} />
            <Route path="/onboarding" element={<AccountBoundary><Onboarding /></AccountBoundary>} />

            {/* Root: Landing Page for guests/crawlers, Dashboard for authenticated users */}
            <Route path="/" element={<HomeRoute />}>
              <Route index element={<Home />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="more" element={<More />} />
              <Route path="focus" element={<Social key="solo" />} />
              <Route path="social" element={<ProtectedRoute member><Social key="social" /></ProtectedRoute>} />
            </Route>

            {/* Public Guides vs Protected App Views */}
            <Route
              path="/habits"
              element={<PublicOrProtected publicComponent={HabitsGuide} protectedComponent={MyHabits} />}
            />
            <Route
              path="/habits/new"
              element={
                <ProtectedRoute>
                  <CreateHabit />
                </ProtectedRoute>
              }
            />
            <Route
              path="/goals"
              element={<PublicOrProtected publicComponent={GoalsGuide} protectedComponent={Goals} />}
            />
            <Route
              path="/goals/:goalId"
              element={
                <ProtectedRoute>
                  <GoalDetail />
                </ProtectedRoute>
              }
            />
            <Route path="/tasks" element={<TasksGuide />} />
            <Route path="/focus-timer" element={<FocusTimerGuide />} />
            <Route
              path="/journal"
              element={<PublicOrProtected publicComponent={JournalGuide} protectedComponent={Journal} />}
            />
            <Route
              path="/analytics"
              element={<PublicOrProtected publicComponent={AnalyticsGuide} protectedComponent={Analytics} />}
            />
            <Route
              path="/ai-coach"
              element={<PublicOrProtected publicComponent={AICoachGuide} protectedComponent={AICoach} />}
            />

            {/* Informational & Support Pages */}
            <Route path="/about" element={<AboutPage />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/support" element={<HelpSupport />} />
            <Route path="/feedback" element={<Feedback />} />

            {/* User App Settings & Activity */}
            <Route
              path="/reminders"
              element={
                <ProtectedRoute>
                  <Reminders />
                </ProtectedRoute>
              }
            />
            <Route
              path="/themes"
              element={
                <ProtectedRoute>
                  <ThemesAppearance />
                </ProtectedRoute>
              }
            />
            <Route path="/invite/:code" element={<InviteLanding />} />
            <Route
              path="/sync"
              element={
                <ProtectedRoute member>
                  <BackupSync />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity"
              element={
                <ProtectedRoute>
                  <Activity />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity/history"
              element={
                <ProtectedRoute>
                  <ActivityHistory />
                </ProtectedRoute>
              }
            />

            {/* Direct Leaderboard Route (public preview for guests & local explorers, live rankings for signed-in members) */}
            <Route path="/leaderboard" element={<LeaderboardRoute />} />
            <Route path="/profile" element={<Navigate to="/more" replace />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TimerProvider>
        <SplashScreen />
        <HabitNotificationEngine /><RequestAlerts />
        <OfflineStatusBanner />
        <PWAUpdateToast />
        <PWAInstallBanner />
        <BrowserRouter>
          <AnimatedAppRoutes />
          <VercelAnalytics />
        </BrowserRouter>
      </TimerProvider>
    </AuthProvider>
  );
}

