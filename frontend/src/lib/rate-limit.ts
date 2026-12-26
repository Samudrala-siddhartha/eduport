// Rate limiting utility for auth and sensitive endpoints.
//
// Uses an in-memory sliding-window counter keyed by identifier (e.g. IP or email).
// In production, this should be backed by Redis or a shared store for multi-instance
// deployments. For single-instance deployments this provides basic brute-force
// protection.

interface RateLimitWindow {
  count: number;
  resetAt: number;
}

const windows = new Map<string, RateLimitWindow>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function rateLimit(
  identifier: string,
  { maxRequests, windowMs }: { maxRequests: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const existing = windows.get(identifier);

  if (!existing || now >= existing.resetAt) {
    // Start a new window
    windows.set(identifier, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1, resetAt: now + windowMs };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count++;
  return { allowed: true, remaining: maxRequests - existing.count, resetAt: existing.resetAt };
}

export function resetRateLimit(identifier: string): void {
  windows.delete(identifier);
}

// Cleanup old windows periodically to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, window] of windows.entries()) {
    if (now >= window.resetAt) {
      windows.delete(key);
    }
  }
}, 60 * 1000);

// Pre-configured rate limiters
export const AUTH_RATE_LIMIT = {
  maxRequests: 5, // 5 attempts
  windowMs: 15 * 60 * 1000, // per 15 minutes
};

export const SIGNUP_RATE_LIMIT = {
  maxRequests: 3, // 3 signups
  windowMs: 15 * 60 * 1000, // per 15 minutes
};

export const PASSWORD_RESET_RATE_LIMIT = {
  maxRequests: 3, // 3 resets
  windowMs: 15 * 60 * 1000, // per 15 minutes
};
