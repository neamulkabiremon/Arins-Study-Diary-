"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { apiLogin, hasApiBaseUrl } from "@/lib/api";
import { isDemoMode } from "@/lib/mode";
import { setSession } from "@/lib/session";

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const demo = isDemoMode();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isDemoMode()) {
        setError("Demo mode is on — open /today without signing in.");
        return;
      }
      if (!hasApiBaseUrl()) {
        setError("Set NEXT_PUBLIC_API_BASE_URL to your Lambda API first.");
        return;
      }
      const { token, user } = await apiLogin(email, password);
      setSession(token, {
        id: user.id,
        role: user.role,
        email: user.email,
        displayName: user.displayName,
        avatarDataUrl: user.avatarDataUrl ?? null,
        features: user.features,
      });

      const next = search.get("next");
      const safeNext =
        next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.push(safeNext ?? "/today");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative mx-auto flex min-h-[min(100dvh,100svh)] w-full max-w-lg flex-col justify-center px-1 py-10 sm:px-2">
      <div
        className="pointer-events-none absolute -left-8 bottom-16 h-40 w-40 rounded-full bg-leaf-soft/50 blur-3xl sm:h-52 sm:w-52"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-6 top-10 h-36 w-36 rounded-full bg-lavender-soft/80 blur-3xl sm:h-48 sm:w-48"
        aria-hidden
      />

      <div className="animate-rise relative z-10 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/pip-mark.svg"
          alt=""
          width={72}
          height={72}
          className="mx-auto h-[4.5rem] w-[4.5rem] rounded-[1.15rem] shadow-soft ring-1 ring-lavender-soft/80"
        />
        <h1 className="mt-5 font-display text-[2.35rem] leading-none tracking-tight text-lavender-deep sm:text-5xl">
          Study Diary
        </h1>
        <p className="mt-3 text-sm font-semibold uppercase tracking-[0.16em] text-lavender">
          Pip is with you
        </p>
        <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-ink-muted">
          Plan tonight. One Frog first. Finish soft — no guilt.
        </p>
      </div>

      <div className="animate-rise-delay relative z-10 mt-8 rounded-[1.65rem] border border-lavender-soft/70 bg-card/95 p-6 shadow-soft backdrop-blur-md sm:p-8">
        {demo ? (
          <p className="mb-5 rounded-2xl bg-gold-soft/80 px-4 py-3 text-sm text-ink">
            Demo mode is active.{" "}
            <a
              href="/today"
              className="font-bold text-lavender-deep underline-offset-2 hover:underline"
            >
              Continue to Today
            </a>
          </p>
        ) : null}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              className="block text-sm font-semibold text-ink"
              htmlFor="email"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-lavender-mid/45 bg-ivory/80 px-4 py-3.5 text-base text-ink outline-none transition placeholder:text-ink-muted/50 focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender-soft sm:text-sm"
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                className="block text-sm font-semibold text-ink"
                htmlFor="password"
              >
                Password
              </label>
              <button
                type="button"
                className="text-xs font-semibold text-lavender-deep underline-offset-2 hover:underline"
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-lavender-mid/45 bg-ivory/80 px-4 py-3.5 text-base text-ink outline-none transition placeholder:text-ink-muted/50 focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender-soft sm:text-sm"
              autoComplete="current-password"
            />
          </div>
          <Button
            type="submit"
            fullWidth
            disabled={loading}
            className="!mt-2 !min-h-12 !rounded-2xl !text-base"
          >
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        {error ? (
          <p
            className="animate-rise mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>

      <p className="animate-rise-delay-2 relative z-10 mt-6 text-center text-xs leading-relaxed text-ink-muted">
        Invite-only · Arin & Emon · Asia/Dhaka
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70dvh] items-center justify-center text-sm text-ink-muted">
          Opening diary…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
