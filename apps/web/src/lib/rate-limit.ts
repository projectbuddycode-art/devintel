type RateWindow = {
  hits: number[];
};

type GlobalRateLimit = typeof globalThis & { __devintelRateLimit?: Map<string, RateWindow> };

function store(): Map<string, RateWindow> {
  const globalRef = globalThis as GlobalRateLimit;
  globalRef.__devintelRateLimit ??= new Map();
  return globalRef.__devintelRateLimit;
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  const windows = store();
  const cutoff = now - windowMs;
  const existing = windows.get(key);
  const hits = (existing?.hits ?? []).filter((stamp) => stamp > cutoff);
  if (hits.length >= limit) {
    windows.set(key, { hits });
    const oldest = hits[0] ?? now;
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: Math.max(0, oldest + windowMs - now),
    };
  }
  hits.push(now);
  windows.set(key, { hits });
  return {
    allowed: true,
    remaining: Math.max(0, limit - hits.length),
    retryAfterMs: 0,
  };
}

export function resetRateLimitForTests(): void {
  const globalRef = globalThis as GlobalRateLimit;
  globalRef.__devintelRateLimit = new Map();
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
