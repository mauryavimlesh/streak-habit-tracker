export const MIN = 60000;
export const THEMES = ['Quiet library', 'Rain', 'Brown noise', 'Forest'] as const;
export function videoId(raw: string) {
  if (!raw.trim()) return '';
  try {
    const trimmed=raw.trim();
    if (trimmed.length>2048) return null;
    const u = new URL(/^https:\/\//i.test(trimmed) ? trimmed : 'https://'+trimmed);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const allowed = ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtube-nocookie.com','youtube-nocookie.com'];
    if (!allowed.includes(u.hostname)) return null;
    const h = u.hostname.replace(/^(www|m)\./, '');
    const parts = u.pathname.split('/');
    const id =
      h === 'youtu.be'
        ? parts[1]
        : ['youtube.com','music.youtube.com','youtube-nocookie.com'].includes(h)
          ? parts[1] === 'watch'
            ? u.searchParams.get('v')
            : ['live', 'embed', 'shorts'].includes(parts[1])
              ? parts[2]
              : null
          : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
export const codeValid = (s: string) => /^[A-Za-z0-9]{20}$/.test(s);
export function duration(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
export function displayTime(n: number) {
  return n >= 60 ? Math.floor(n / 60) + 'h ' + (n % 60) + 'm' : n + 'm';
}
export function periods(ms: number) {
  const day = Math.floor(ms / 86400000);
  return { day, week: Math.floor((day + 3) / 7), month: new Date(ms).toISOString().slice(0, 7) };
}
export function tally(old: any, minutes: number, ms: number) {
  const current = periods(ms);
  const prior = periods(old?.ended?.toMillis() || 0);
  return {
    total: (old?.total || 0) + minutes,
    daily: (prior.day === current.day ? old?.daily || 0 : 0) + minutes,
    weekly: (prior.week === current.week ? old?.weekly || 0 : 0) + minutes,
    monthly: (prior.month === current.month ? old?.monthly || 0 : 0) + minutes,
  };
}
export function points(row: any, window: string, now: number) {
  const stats = tally(row, 0, now);
  return window === 'App XP'
    ? row.xp
    : window === 'Today'
      ? stats.daily
      : window === 'Week'
        ? stats.weekly
        : window === 'Month'
          ? stats.monthly
          : stats.total;
}
export function league(mins: number) {
  return ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Legend'][
    [60, 180, 360, 600, 900, 1500].filter((n) => mins >= n).length
  ];
}
