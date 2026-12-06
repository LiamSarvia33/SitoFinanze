interface AttemptRecord {
  count: number;
  resetAt: number;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minuti

const attempts = new Map<string, AttemptRecord>();

function cleanupExpired(now: number) {
  if (attempts.size < 200) return;
  for (const [key, record] of attempts.entries()) {
    if (record.resetAt <= now) {
      attempts.delete(key);
    }
  }
}

export function checkLoginRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  cleanupExpired(now);

  const record = attempts.get(ip);
  if (!record || record.resetAt <= now) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (record.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const record = attempts.get(ip);

  if (!record || record.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }

  record.count += 1;
}

export function clearLoginAttempts(ip: string): void {
  attempts.delete(ip);
}
