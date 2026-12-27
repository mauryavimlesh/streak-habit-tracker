import React, { Suspense, useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { StreakDock } from '../../premium/StreakDock';
import { RouteSkeleton } from '../RouteSkeleton';

const routes = { habits: '/', focus: '/focus', social: '/social', leaderboard: '/social?tab=rankings' };

export default function MainLayout() {
  const { pathname, search } = useLocation();
  const go = useNavigate();
  const params = new URLSearchParams(search);
  const active =
    pathname === '/focus'
      ? 'focus'
      : pathname === '/social'
        ? params.get('tab') === 'rankings'
          ? 'leaderboard'
          : 'social'
        : 'habits';
  const viewport = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [pathname, search]);
  const classic = pathname === '/calendar' || pathname === '/more' || params.get('view') === 'dashboard';
  const homeCustomDock = pathname === '/' && !params.has('habit') && !params.has('view');

  return (
    <div className={'flex flex-col h-[100dvh] text-text-primary overflow-hidden relative ' + (classic ? 'bg-background' : 'bg-black')}>
      <main
        ref={viewport}
        className={
          'flex-1 overflow-y-auto w-full overscroll-y-contain pt-[env(safe-area-inset-top,0px)] ' +
          (homeCustomDock ? 'pb-0' : 'app-main-content')
        }
      >
        <Suspense fallback={<RouteSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      {!params.has('habit') && !homeCustomDock && (
        <StreakDock activeTab={active} onSelectTab={(key) => go(routes[key])} />
      )}
    </div>
  );
}
