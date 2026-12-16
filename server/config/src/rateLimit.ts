import { createHash } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

// Small in-memory limiters. One process, one memory: behind several instances use the proxy's limiter as well.
// Behind a reverse proxy set TRUST_PROXY=1 so `req.ip` is the visitor and not the proxy.

interface Options {
  windowMs: number;
  max: number;
  /** what counts as "the same caller": defaults to the IP */
  key?: (req: Request) => string;
  /** text for the 429 body */
  message?: string;
}

const ipOf = (req: Request): string => req.ip ?? req.socket?.remoteAddress ?? "unknown";

/** A fixed-window counter: hit(key) counts one and says whether the key is over the limit. */
export function createCounter({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = Date.now();

  const sweep = (now: number) => {
    if (now - lastSweep <= windowMs) return;
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    lastSweep = now;
  };

  return {
    /** count one hit; returns 0 when allowed, else seconds until the window resets */
    hit(key: string): number {
      const now = Date.now();
      sweep(now);
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return 0;
      }
      entry.count += 1;
      return entry.count > max ? Math.ceil((entry.resetAt - now) / 1000) : 0;
    },
    /** seconds until the key may try again, without counting; 0 when allowed */
    blocked(key: string): number {
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= now || entry.count < max) return 0;
      return Math.ceil((entry.resetAt - now) / 1000);
    },
    reset(key: string): void {
      hits.delete(key);
    },
  };
}

const tooMany = (res: Response, retryAfter: number, message: string) => {
  res.setHeader("Retry-After", String(retryAfter));
  res.status(429).json({ error: "rate_limited", message });
};

export function rateLimit({ windowMs, max, key = ipOf, message = "Too many requests. Try again in a minute." }: Options) {
  const counter = createCounter({ windowMs, max });
  return (req: Request, res: Response, next: NextFunction): void => {
    const retryAfter = counter.hit(key(req));
    if (retryAfter) return tooMany(res, retryAfter, message);
    next();
  };
}

/** The credential a request carries (hashed), or its IP when it has none. Used to key per-caller limits. */
export const callerKey = (req: Request): string => {
  const apiKey = req.headers["x-api-key"];
  const auth = req.headers.authorization;
  const cred = typeof apiKey === "string" && apiKey ? apiKey : auth?.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  return cred ? `k:${createHash("sha256").update(cred).digest("hex").slice(0, 32)}` : `ip:${ipOf(req)}`;
};

/** Every /v1 and /mcp request: 600 a minute per credential (or IP). Mounted in server/app.ts. */
export const apiLimit = rateLimit({ windowMs: 60_000, max: 600, key: callerKey });

/** Routes that call a paid AI model: 20 a minute per credential. Put it on every new AI route. */
export const aiLimit = rateLimit({
  windowMs: 60_000,
  max: 20,
  key: callerKey,
  message: "Too many AI requests. Try again in a minute.",
});

// Failed sign-ins with a key or token, per IP only (changing the key must not reset it).
const authFailures = createCounter({ windowMs: 15 * 60_000, max: 30 });

/** Seconds the IP must wait because of failed auth; 0 when it may try. */
export const authBlockedFor = (req: Request): number => authFailures.blocked(`ip:${ipOf(req)}`);
/** Count one failed auth attempt from the request's IP. */
export const recordAuthFailure = (req: Request): void => {
  authFailures.hit(`ip:${ipOf(req)}`);
};
/** Answer 429 when the IP is blocked for failed auth. Returns true when it answered. */
export const refuseIfAuthBlocked = (req: Request, res: Response): boolean => {
  const wait = authBlockedFor(req);
  if (!wait) return false;
  tooMany(res, wait, "Too many failed sign-in attempts. Try again later.");
  return true;
};

// Owner sign-in (app/login/actions.ts), per IP. Next.js bundles its own copy of this module, so these counters live
// in the Next.js process memory, separate from the Express ones above; that is fine for a per-IP login limit.
const ownerLogins = createCounter({ windowMs: 15 * 60_000, max: 10 });

/** Seconds this IP must wait before another owner sign-in attempt; 0 when it may try. */
export const ownerLoginBlockedFor = (ip: string): number => ownerLogins.blocked(ip || "unknown");
/** Count one failed owner sign-in from this IP. */
export const recordOwnerLoginFailure = (ip: string): void => {
  ownerLogins.hit(ip || "unknown");
};
/** Clear the count after a successful sign-in. */
export const clearOwnerLoginFailures = (ip: string): void => ownerLogins.reset(ip || "unknown");
