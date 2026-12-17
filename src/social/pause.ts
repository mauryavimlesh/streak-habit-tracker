export type Pause = { session: number; since: number; elapsed: number };
export function pauseTime(pause: Pause | undefined, start: number, now: number) {
  if (!pause || pause.session !== start) return 0;
  return Math.max(0, pause.elapsed + (pause.since ? Math.max(0,now - pause.since) : 0));
}
export function changePause(pause: Pause | undefined, start: number, now: number): Pause {
  return {session:start, since:pause?.session === start && pause.since ? 0 : now, elapsed:pauseTime(pause,start,now)};
}
