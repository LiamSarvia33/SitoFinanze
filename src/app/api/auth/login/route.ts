import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  isAuthConfigured,
  verifyPassword,
} from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  recordFailedLogin,
} from "@/lib/rate-limit";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(request: NextRequest) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Configurazione mancante: imposta APP_PASSWORD e AUTH_SECRET nelle variabili d'ambiente.",
      },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const rateCheck = checkLoginRateLimit(ip);

  if (!rateCheck.allowed) {
    return NextResponse.json(
      {
        error: `Troppi tentativi falliti. Riprova tra ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minuti.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
      }
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === "string") {
      password = body.password;
    }
  } catch {
    return NextResponse.json(
      { error: "Richiesta non valida." },
      { status: 400 }
    );
  }

  const valid = await verifyPassword(password);
  if (!valid) {
    recordFailedLogin(ip);
    return NextResponse.json(
      { error: "Password non corretta." },
      { status: 401 }
    );
  }

  clearLoginAttempts(ip);
  const token = await createSessionToken();

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return response;
}
