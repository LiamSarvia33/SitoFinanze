export const SESSION_COOKIE_NAME = "sf_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 giorni

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return new Uint8Array(digest);
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(sig);
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.APP_PASSWORD && process.env.AUTH_SECRET);
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET non configurato nelle variabili d'ambiente.");
  }
  return secret;
}

/**
 * Verifica la password usando confronto in tempo costante sugli hash SHA-256.
 */
export async function verifyPassword(inputPassword: string): Promise<boolean> {
  const expected = process.env.APP_PASSWORD;
  if (!expected || !inputPassword) return false;

  const [inputHash, expectedHash] = await Promise.all([
    sha256(inputPassword),
    sha256(expected),
  ]);
  return constantTimeEqual(inputHash, expectedHash);
}

/**
 * Crea un token di sessione firmato con HMAC-SHA256 e scadenza a 30 giorni.
 */
export async function createSessionToken(): Promise<string> {
  const secret = getAuthSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = toHex(nonceBytes.buffer);
  const payload = `${expiresAt}.${nonce}`;
  const signature = await hmacSign(payload, secret);
  return `${payload}.${signature}`;
}

/**
 * Valida la firma HMAC e la scadenza del token di sessione.
 */
export async function verifySessionToken(
  token: string | undefined
): Promise<boolean> {
  if (!token || !process.env.AUTH_SECRET) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expiresAtStr, nonce, signature] = parts;
  const expiresAt = Number(expiresAtStr);
  if (!Number.isInteger(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const payload = `${expiresAtStr}.${nonce}`;
  const expectedSig = await hmacSign(payload, process.env.AUTH_SECRET);
  return constantTimeEqual(
    encoder.encode(signature),
    encoder.encode(expectedSig)
  );
}
