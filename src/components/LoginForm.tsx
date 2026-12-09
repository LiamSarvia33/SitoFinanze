"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";

function sanitizeRedirect(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/";
  }
  return nextParam;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!password.trim() || loading) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        setError(data.error ?? "Accesso non riuscito.");
        setLoading(false);
        return;
      }

      const target = sanitizeRedirect(searchParams.get("next"));
      router.push(target);
      router.refresh();
    } catch {
      setError("Errore di rete. Riprova tra qualche secondo.");
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <svg
        className="login-waves"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 560 C 260 660, 480 620, 740 460 C 980 310, 1220 270, 1440 420 L 1440 900 L 0 900 Z"
          fill="url(#waveGrad1)"
        />
        <path
          d="M0 560 C 260 660, 480 620, 740 460 C 980 310, 1220 270, 1440 420"
          fill="none"
          stroke="rgba(16, 185, 129, 0.22)"
          strokeWidth="1.5"
        />
        <defs>
          <linearGradient id="waveGrad1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(16, 185, 129, 0.12)" />
            <stop offset="50%" stopColor="rgba(14, 42, 62, 0.22)" />
            <stop offset="100%" stopColor="rgba(8, 13, 20, 0.05)" />
          </linearGradient>
        </defs>
      </svg>

      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-icon" aria-hidden="true">
          <Lock size={22} strokeWidth={1.9} />
        </div>

        <h1 id="login-heading" className="login-title">
          FinancIO<span className="brand-dot" aria-hidden="true" />
        </h1>
        <p className="login-subtitle">
          Inserisci la tua password personale per accedere.
        </p>

        <div className="login-divider" aria-hidden="true" />

        <form onSubmit={handleSubmit}>
          <label
            htmlFor="password-input"
            className="field-label login-field-label"
          >
            <Lock size={13} strokeWidth={2} />
            <span>Password</span>
          </label>
          <div className="input-wrap">
            <input
              id="password-input"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoComplete="current-password"
              autoFocus
              required
              className="input input-with-toggle login-input"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="input-toggle"
              aria-label={showPassword ? "Nascondi password" : "Mostra password"}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <div className="login-row">
            <label className="login-checkbox">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Rimani connesso</span>
            </label>

            <button
              type="button"
              className="login-link"
              onClick={() => setShowHint((v) => !v)}
            >
              Password dimenticata?
            </button>
          </div>

          {showHint ? (
            <p className="login-hint">
              La password personale si modifica da{" "}
              <strong>Vercel → Environment Variables</strong> (<code>APP_PASSWORD</code>).
            </p>
          ) : null}

          {error ? (
            <p className="error-text" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="btn btn-primary login-submit"
            id="login-submit-btn"
          >
            {loading ? "Verifica in corso..." : "Accedi"}
          </button>
        </form>

        <p className="login-footer">
          <ShieldCheck size={13} />
          <span>Connessione protetta • FinancIO Secure</span>
        </p>
      </section>
    </main>
  );
}
