import type { Request, Response, NextFunction } from "express";

// A small in-memory limiter for the endpoints that take a password or a secret, so they cannot be guessed at speed.
// One process, one memory: behind several instances use the proxy's limiter as well. Behind a reverse proxy set
// TRUST_PROXY=1 so `req.ip` is the visitor and not the proxy.
//
// KEEP IN SYNC with apps/admin-worker/src/rateLimit.ts (a test in admin-worker compares them).

interface Options {
  windowMs: number;
  max: number;
  /** what counts as "the same caller": defaults to the IP; add the account being tried to stop one account being ground down */
  key?: (req: Request) => string;
}

export function rateLimit({ windowMs, max, key = (req) => req.ip ?? "unknown" }: Options) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = Date.now();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (now - lastSweep > windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      lastSweep = now;
    }
    const k = key(req);
    const entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      hits.set(k, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: "Too many attempts. Try again in a minute." });
      return;
    }
    next();
  };
}
