"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FrogodayHero } from "@/components/brand/FrogodayMark";
import { Button } from "@/components/ui/Button";
import {
  apiAcceptPartnerInvite,
  apiLogin,
  hasApiBaseUrl,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mode";
import { setSession } from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";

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
      let sessionUser = toSessionUser(user);
      const inviteCode = search.get("invite")?.trim();
      if (inviteCode && !sessionUser.partner) {
        try {
          const { partner } = await apiAcceptPartnerInvite(inviteCode);
          sessionUser = toSessionUser({
            ...user,
            partner,
            partnerId: partner?.id ?? null,
          });
        } catch {
          /* invite can be retried from /join */
        }
      }
      setSession(token, sessionUser);

      const next = search.get("next");
      const safeNext =
        next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.push(
        safeNext ?? (inviteCode ? `/join/${encodeURIComponent(inviteCode)}` : "/today"),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative mx-auto flex min-h-[min(100dvh,100svh)] w-full max-w-md flex-col justify-center px-1 py-10 sm:max-w-lg sm:px-2">
      <div
        className="pointer-events-none absolute inset-x-0 -top-8 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(196,160,232,0.28),_transparent_65%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-10 bottom-20 h-44 w-44 rounded-full bg-leaf-soft/45 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-8 top-24 h-40 w-40 rounded-full bg-lavender-soft/70 blur-3xl"
        aria-hidden
      />

      <div className="animate-rise relative z-10">
        <FrogodayHero />
      </div>

      <div className="animate-rise-delay relative z-10 mt-9 rounded-[1.75rem] border border-lavender-soft/60 bg-card/95 p-6 shadow-soft backdrop-blur-md sm:p-8">
        <p className="mb-5 text-center text-sm font-semibold text-lavender-deep">
          Sign in to today&apos;s Frog
        </p>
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

      <p className="animate-rise-delay-2 relative z-10 mt-7 text-center text-sm text-ink-muted">
        New here?{" "}
        <a
          href="/signup"
          className="font-semibold text-lavender-deep underline-offset-2 hover:underline"
        >
          Create an account
        </a>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70dvh] items-center justify-center text-sm text-ink-muted">
          Opening Frogoday…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
