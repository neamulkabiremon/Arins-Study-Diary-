"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { FrogodayHero } from "@/components/brand/FrogodayMark";
import { Button } from "@/components/ui/Button";
import {
  apiAcceptPartnerInvite,
  apiMe,
  hasApiBaseUrl,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mode";
import { getToken, isLoggedIn, setSession } from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";

function JoinInner() {
  const params = useParams();
  const router = useRouter();
  const code = String(params.code || "").trim();
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [approved,setApproved]=useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    setLoggedIn(isLoggedIn());
  }, []);

  useEffect(() => {
    if (!code) {
      setStatus("error");
      setMessage("Missing invite code.");
      return;
    }
    if (isDemoMode()) {
      setMessage("Demo mode — pairing is skipped.");
      return;
    }
    if (!hasApiBaseUrl()) {
      setStatus("error");
      setMessage("API is not configured.");
      return;
    }
    if (!loggedIn||!approved) return;

    let cancelled = false;
    setStatus("working");
    void (async () => {
      try {
        const { partner } = await apiAcceptPartnerInvite(code);
        const token = getToken();
        if (!token) throw new Error("Not signed in");
        const { user } = await apiMe();
        if (cancelled) return;
        setSession(
          token,
          toSessionUser({
            ...user,
            partner: partner ?? user.partner,
            partnerId: partner?.id ?? user.partnerId ?? null,
          }),
        );
        setStatus("done");
        setMessage(
          partner
            ? `You’re paired with ${partner.displayName}.`
            : "You’re paired.",
        );
        setTimeout(() => router.replace("/together"), 900);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setMessage(
          err instanceof Error ? err.message : "Could not accept invite",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, loggedIn, router, approved]);

  return (
    <div className="relative mx-auto flex min-h-[min(100dvh,100svh)] w-full max-w-md flex-col justify-center px-1 py-10">
      <div className="animate-rise relative z-10">
        <FrogodayHero />
      </div>
      <div className="animate-rise-delay relative z-10 mt-9 rounded-[1.75rem] border border-lavender-soft/60 bg-card/95 p-6 shadow-soft sm:p-8">
        <p className="text-center text-sm font-semibold text-lavender-deep">
          Partner invite
        </p>
        <p className="mt-3 text-center text-sm text-ink-muted">
          {status === "working"
            ? "Linking you…"
            : message ||
              (loggedIn
                ? "Only accept an invitation from someone you trust. Your partner can see shared plans, photos and notes."
                : "Create an account or sign in to join your partner.")}
        </p>

        {loggedIn&&!approved&&code&&<div className="mt-4 flex items-center justify-around"><Link href="/today">Stay solo</Link><Button onClick={()=>setApproved(true)}>Accept invitation</Button></div>}
        {!loggedIn && code ? (
          <div className="mt-6 flex flex-col gap-3">
            <Link href={`/signup?invite=${encodeURIComponent(code)}`}>
              <Button fullWidth className="!min-h-12 !rounded-2xl">
                Create account & join
              </Button>
            </Link>
            <Link href={`/login?invite=${encodeURIComponent(code)}&next=${encodeURIComponent(`/join/${code}`)}`}>
              <Button
                fullWidth
                variant="secondary"
                className="!min-h-12 !rounded-2xl"
              >
                I already have an account
              </Button>
            </Link>
          </div>
        ) : null}

        {status === "error" ? (
          <p className="mt-4 rounded-xl bg-danger-soft px-3 py-2.5 text-center text-sm text-danger">
            {message}
          </p>
        ) : null}
        {status === "done" ? (
          <p className="mt-4 text-center text-sm font-semibold text-leaf">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[70dvh] items-center justify-center text-sm text-ink-muted">
          Opening invite…
        </div>
      }
    >
      <JoinInner />
    </Suspense>
  );
}
