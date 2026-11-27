// Tiny per-process in-memory rate limiter, keyed by caller (e.g. IP).
// shortcut: single-process only; move to a shared store (Redis) if the API ever runs on several instances.
export function makeRateLimiter(max, windowMs) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const e = hits.get(key);
    if (!e || e.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
    return ++e.n > max;
  };
}
