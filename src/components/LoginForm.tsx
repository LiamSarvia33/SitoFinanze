"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";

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
      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-icon" aria-hidden="true">
          <Lock size={20} strokeWidth={1.8} />
        </div>

        <h1 id="login-heading" className="login-title">
          SitoFinanze
        </h1>
        <p className="login-subtitle">
          Inserisci la tua password personale per accedere.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="password-input" className="field-label">
            Password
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
              className="input input-with-toggle"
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
      </section>
    </main>
  );
}
