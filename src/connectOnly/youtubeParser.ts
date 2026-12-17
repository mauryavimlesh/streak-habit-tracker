/**
 * Safe YouTube Link Parser & Embed URL Builder.
 * Strictly validates protocol, hostname allowlist, and 11-char video ID
 * to prevent XSS, open-redirect, or arbitrary iframe injection.
 */

export interface SafeYouTubeParseSuccess {
  valid: true;
  videoId: string;
  startSeconds: number;
  canonicalWatchUrl: string;
  embedUrl: string;
}

export interface SafeYouTubeParseFailure {
  valid: false;
  reason: string;
}

export type SafeYouTubeParseResult =
  | SafeYouTubeParseSuccess
  | SafeYouTubeParseFailure;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const MAX_START_SECONDS = 86_400; // 24 hours max timestamp

function parseStartSeconds(raw: string | null): number {
  if (!raw) return 0;
  const cleaned = raw.trim().toLowerCase();
  if (/^\d+$/.test(cleaned)) {
    const secs = Number.parseInt(cleaned, 10);
    return Number.isFinite(secs) && secs >= 0 ? Math.min(secs, MAX_START_SECONDS) : 0;
  }

  // Support 1h2m3s, 2m30s, 45s formats
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(cleaned);
  if (!match) return 0;
  const h = match[1] ? Number.parseInt(match[1], 10) : 0;
  const m = match[2] ? Number.parseInt(match[2], 10) : 0;
  const s = match[3] ? Number.parseInt(match[3], 10) : 0;
  const total = h * 3600 + m * 60 + s;
  return Number.isFinite(total) && total >= 0 ? Math.min(total, MAX_START_SECONDS) : 0;
}

export function parseYouTubeUrl(rawInput: string): SafeYouTubeParseResult {
  if (typeof rawInput !== 'string') {
    return { valid: false, reason: 'URL must be a string.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { valid: false, reason: 'URL is empty or exceeds maximum length.' };
  }

  // Block explicit dangerous schemes before parsing
  if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
    return { valid: false, reason: 'Unsupported URL scheme.' };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, reason: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Only HTTP/HTTPS YouTube links are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credentials in URL are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return { valid: false, reason: 'Host is not an allowed YouTube domain.' };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  let extractedId = '';

  if (host === 'youtu.be') {
    extractedId = segments[0] ?? '';
  } else if (parsed.pathname === '/watch' || parsed.pathname === '/watch/') {
    extractedId = parsed.searchParams.get('v') ?? '';
  } else if (
    segments.length >= 2 &&
    (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live' || segments[0] === 'v')
  ) {
    extractedId = segments[1] ?? '';
  } else if (parsed.searchParams.has('v')) {
    extractedId = parsed.searchParams.get('v') ?? '';
  }

  if (!VIDEO_ID_REGEX.test(extractedId)) {
    return { valid: false, reason: 'Invalid or missing YouTube video ID.' };
  }

  const startSeconds = parseStartSeconds(
    parsed.searchParams.get('t') ?? parsed.searchParams.get('start')
  );

  const query = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (startSeconds > 0) {
    query.set('start', String(startSeconds));
  }

  return {
    valid: true,
    videoId: extractedId,
    startSeconds,
    canonicalWatchUrl: `https://www.youtube.com/watch?v=${extractedId}${
      startSeconds > 0 ? `&t=${startSeconds}s` : ''
    }`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${extractedId}?${query.toString()}`,
  };
}

export function extractYouTubeFromText(input: string): SafeYouTubeParseSuccess | null {
  if (typeof input !== 'string' || !input.trim()) return null;

  const direct = parseYouTubeUrl(input);
  if ('videoId' in direct && direct.valid) {
    return direct;
  }

  const matches = input.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi);
  if (!matches) return null;

  for (const token of matches) {
    const cleaned = token.replace(/[),.;!?]+$/, '');
    const res = parseYouTubeUrl(cleaned);
    if ('videoId' in res && res.valid) {
      return res;
    }
  }

  return null;
}
