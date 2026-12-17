// Never use a local guest record to authorize a registered account.
type Profile = Record<string, any>;
type Stop = () => void;
type Watch = (receive: (data: Profile | undefined) => void, fail: (error: unknown) => void) => Stop;

function codeOf(error: unknown) {
  return String((error as {code?: string})?.code || 'unknown');
}

export function profileFailure(error: unknown) {
  const code = codeOf(error);
  if (code === 'resource-exhausted') return 'Cloud sync has reached its usage limit. Please try again later.';
  if (code === 'permission-denied') return 'Firebase denied profile access. Retry to refresh your session.';
  if (code === 'unauthenticated' || code.startsWith('auth/')) return 'Your session needs to be refreshed. Retry or sign in again.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'The profile service is unreachable. Check your connection and retry.';
  return 'Your profile could not be read. Retry to reconnect.';
}

export function observeProfile(options: {
  current: () => boolean;
  watch: Watch;
  read: (refresh: boolean) => Promise<Profile | undefined>;
  receive: (data: Profile) => void;
  failed: (message: string) => void;
  timeout?: number;
}) {
  let stopped = false;
  let version = 0;
  let recovering = false;
  const current = () => !stopped && options.current();
  const timeout = options.timeout ?? 12000;
  const initial = setTimeout(() => recover({code:'deadline-exceeded'}), timeout);
  let deadline: ReturnType<typeof setTimeout> | undefined;

  function receive(data: Profile | undefined) {
    if (!current()) return;
    ++version;
    clearTimeout(initial);
    clearTimeout(deadline);
    recovering = false;
    options.receive(data ?? {});
  }

  // One bounded, independent HTTPS read if the streaming connection fails.
  // A late response must never replace a newer snapshot or a new account.
  async function recover(error: unknown) {
    if (!current() || recovering) return;
    clearTimeout(initial);
    const code = codeOf(error);
    if (code === 'resource-exhausted') {
      options.failed(profileFailure(error));
      return;
    }
    recovering = true;
    const attempt = ++version;
    deadline = setTimeout(() => {
      if (current() && version === attempt) options.failed(profileFailure({code:'deadline-exceeded'}));
    }, timeout);
    try {
      const data = await options.read(code === 'permission-denied' || code === 'unauthenticated');
      if (version === attempt) receive(data);
    } catch (e) {
      if (current() && version === attempt) {
        clearTimeout(deadline);
        options.failed(profileFailure(e));
      }
    }
  }
  const stop = options.watch(receive, recover);
  return () => {
    stopped = true;
    clearTimeout(initial);
    clearTimeout(deadline);
    stop();
  };
}
