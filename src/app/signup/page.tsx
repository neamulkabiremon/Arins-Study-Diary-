"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FrogodayHero } from "@/components/brand/FrogodayMark";
import { Button } from "@/components/ui/Button";
import { apiAcceptPartnerInvite, apiSignup, hasApiBaseUrl } from "@/lib/api";
import { isDemoMode } from "@/lib/mode";
import { setSession } from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";

function SignupForm() {
  const router = useRouter();
  const search = useSearchParams();
  const inviteCode = search.get("invite")?.trim() || "";
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isDemoMode()) {
        setError("Demo mode is on — open /today without signing up.");
        return;
      }
      if (!hasApiBaseUrl()) {
        setError("Set NEXT_PUBLIC_API_BASE_URL to your Lambda API first.");
        return;
      }
      const { token, user } = await apiSignup({
        email,
        password,
        displayName,
      });
      setSession(token, toSessionUser(user));

      if (inviteCode) {
        try {
          const { partner } = await apiAcceptPartnerInvite(inviteCode);
          setSession(token, toSessionUser({ ...user, partner, partnerId: partner?.id ?? null }));
        } catch (err) {
          setError(
            err instanceof Error
              ? `Account created, but invite failed: ${err.message}`
              : "Account created, but invite failed.",
          );
          router.push("/together");
          return;
        }
      }

      const next = search.get("next");
      const safeNext =
        next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.push(safeNext ?? (inviteCode ? "/together" : "/tomorrow"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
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

      <div className="animate-rise relative z-10">
        <FrogodayHero />
      </div>

      <div className="animate-rise-delay relative z-10 mt-9 rounded-[1.75rem] border border-lavender-soft/60 bg-card/95 p-6 shadow-soft backdrop-blur-md sm:p-8">
        <p className="mb-1 text-center text-sm font-semibold text-lavender-deep">
          Create your Frogoday
        </p>
        <p className="mb-5 text-center text-xs text-ink-muted">
          {inviteCode
            ? "Sign up, then you’ll join your partner automatically."
            : "Start solo — invite a partner anytime from Together."}
        </p>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              className="block text-sm font-semibold text-ink"
              htmlFor="displayName"
            >
              Your name
            </label>
            <input
              id="displayName"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-lavender-mid/45 bg-ivory/80 px-4 py-3.5 text-base text-ink outline-none transition focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender-soft sm:text-sm"
              placeholder="Arin"
              autoComplete="name"
            />
          </div>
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
              className="mt-1.5 w-full rounded-2xl border border-lavender-mid/45 bg-ivory/80 px-4 py-3.5 text-base text-ink outline-none transition focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender-soft sm:text-sm"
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
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-lavender-mid/45 bg-ivory/80 px-4 py-3.5 text-base text-ink outline-none transition focus:border-lavender focus:bg-white focus:ring-2 focus:ring-lavender-soft sm:text-sm"
              autoComplete="new-password"
              placeholder="At least 8 characters"
            />
          </div>
          <Button
            type="submit"
            fullWidth
            disabled={loading}
            className="!mt-2 !min-h-12 !rounded-2xl !text-base"
          >
            {loading ? "Creating…" : "Create account"}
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
        Already have an account?{" "}
        <Link
          href={inviteCode ? `/login?invite=${encodeURIComponent(inviteCode)}` : "/login"}
          className="font-semibold text-lavender-deep underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70dvh] items-center justify-center text-sm text-ink-muted">
          Opening Frogoday…
        </div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
