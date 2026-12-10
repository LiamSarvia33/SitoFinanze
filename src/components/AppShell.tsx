"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Receipt,
  Repeat,
  Smartphone,
  Sun,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { useTheme } from "@/components/ThemeProvider";

const NAV_ITEMS = [
  { href: "/panoramica", label: "Panoramica", icon: LayoutGrid },
  { href: "/spese", label: "Spese", icon: Receipt },
  { href: "/abbonamenti", label: "Abbonamenti", icon: Repeat },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, cycleTheme } = useTheme();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  const themeLabel =
    theme === "dark"
      ? "Tema scuro"
      : theme === "light"
        ? "Tema chiaro"
        : "Tema di sistema";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand" aria-label="FinancIO Home">
            <span className="brand-mark" aria-hidden="true">
              <Wallet size={15} strokeWidth={2.2} />
            </span>
            <span className="brand-wordmark">
              FinancIO<span className="brand-dot" aria-hidden="true" />
            </span>
          </Link>

          <nav className="nav-desktop" aria-label="Navigazione principale">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-pill ${isActive ? "active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="topbar-actions">
            <Link
              href="/spese?new=1"
              className="btn btn-primary btn-desktop-only"
              id="quick-add-desktop"
            >
              <Plus size={16} strokeWidth={2.2} />
              <span>Nuova spesa</span>
            </Link>

            <Link
              href="/"
              className="btn btn-secondary btn-sm"
              title="Torna alla schermata semplificata"
              style={{ height: 36, padding: "0 10px" }}
              id="open-simple-ui-btn"
            >
              <Smartphone size={15} />
              <span>Rapida</span>
            </Link>

            <button
              type="button"
              onClick={cycleTheme}
              className="icon-btn"
              title={`${themeLabel} (clicca per cambiare)`}
              aria-label={themeLabel}
              id="theme-toggle-btn"
            >
              <ThemeIcon size={16} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="icon-btn"
              title="Esci"
              aria-label="Esci"
              id="logout-btn"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">{children}</main>

      <nav className="bottom-nav" aria-label="Navigazione mobile">
        <Link
          href="/panoramica"
          className={`bottom-nav-item ${pathname.startsWith("/panoramica") ? "active" : ""}`}
        >
          <LayoutGrid size={20} />
          <span>Panoramica</span>
        </Link>

        <Link
          href="/spese"
          className={`bottom-nav-item ${pathname.startsWith("/spese") ? "active" : ""}`}
        >
          <Receipt size={20} />
          <span>Spese</span>
        </Link>

        <Link
          href="/spese?new=1"
          className="bottom-nav-fab"
          aria-label="Registra nuova spesa"
          id="quick-add-mobile"
        >
          <Plus size={22} strokeWidth={2.4} />
        </Link>

        <Link
          href="/abbonamenti"
          className={`bottom-nav-item ${pathname.startsWith("/abbonamenti") ? "active" : ""}`}
        >
          <Repeat size={20} />
          <span>Abbonamenti</span>
        </Link>
      </nav>
    </div>
  );
}
