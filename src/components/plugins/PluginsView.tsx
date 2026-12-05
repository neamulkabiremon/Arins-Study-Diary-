"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StickyToast } from "@/components/ui/StickyToast";
import {
  apiGmailAuthUrl,
  apiGmailDisconnect,
  apiGmailStatus,
  apiGmailSync,
  hasApiBaseUrl,
  type GmailStatus,
} from "@/lib/api";
import { getSessionUser } from "@/lib/session";

function GmailMark({ className = "h-10 w-10" }: { className?: string }) {
  // Classic multicolor Gmail “M” mark
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden>
      <path fill="#4285F4" d="M4 12v24l10-7.5V19.5L4 12z" />
      <path fill="#34A853" d="M44 12v24l-10-7.5V19.5L44 12z" />
      <path fill="#EA4335" d="M4 12l20 15 20-15v-2H4v2z" />
      <path fill="#C5221F" d="M14 28.5 4 36h10v-7.5z" />
      <path fill="#FBBC04" d="M34 28.5 44 36H34v-7.5z" />
      <path fill="#FFFFFF" d="M14 19.5v16.5h20V19.5L24 27 14 19.5z" />
      <path fill="#EA4335" d="M14 19.5 24 27l10-7.5H14z" />
    </svg>
  );
}

function PluginsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = getSessionUser();
  const moneyFlag = session?.features?.money ?? true;
  const isAllowed = Boolean(session) && moneyFlag;

  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadGmail = useCallback(async () => {
    if (!hasApiBaseUrl() || !isAllowed) return;
    try {
      setGmail(await apiGmailStatus());
    } catch {
      setGmail(null);
    }
  }, [isAllowed]);

  useEffect(() => {
    if (!isAllowed) return;
    void loadGmail();
  }, [isAllowed, loadGmail]);

  useEffect(() => {
    const flag = searchParams.get("gmail");
    if (!flag) return;
    if (flag === "connected") {
      const email = searchParams.get("email");
      const msg = email
        ? `Gmail connected (${decodeURIComponent(email)}). Sync when you want new bank mail.`
        : "Gmail connected. Sync when you want new bank mail.";
      setGmailError(null);
      setOk(msg);
      void loadGmail();
    } else if (flag === "error") {
      const raw = searchParams.get("reason") || "unknown";
      let reason = raw;
      try {
        reason = decodeURIComponent(raw);
      } catch {
        /* keep */
      }
      const msg = `Gmail connect failed: ${reason}`;
      setGmailError(msg);
      setError(msg);
    }
    router.replace("/plugins", { scroll: false });
  }, [loadGmail, router, searchParams]);

  async function connectGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    try {
      const { url } = await apiGmailAuthUrl();
      window.location.href = url;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not start Gmail connect";
      setGmailError(msg);
      setError(msg);
      setGmailBusy(false);
    }
  }

  async function syncGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    setOk(null);
    try {
      const res = await apiGmailSync();
      const aiBit =
        typeof res.aiLabeled === "number" && res.aiLabeled > 0
          ? `, AI-labeled ${res.aiLabeled}`
          : "";
      const repairBit =
        typeof res.repaired === "number" && res.repaired > 0
          ? `, repaired ${res.repaired}`
          : "";
      setOk(
        res.message ||
          `Accountant sync · scanned ${res.scanned}, added ${res.added}, skipped ${res.skipped}, unparsed ${res.unparsed}${aiBit}${repairBit}. Check Money for anything marked Review.`,
      );
      if (res.quotaHit) {
        setGmailError(
          "Gmail rate limit — wait ~1 minute, then Sync again for remaining mail.",
        );
      }
      await loadGmail();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gmail sync failed";
      setGmailError(msg);
      setError(msg);
    } finally {
      setGmailBusy(false);
    }
  }

  async function disconnectGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    try {
      await apiGmailDisconnect();
      setOk("Gmail disconnected.");
      await loadGmail();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not disconnect Gmail";
      setGmailError(msg);
      setError(msg);
    } finally {
      setGmailBusy(false);
    }
  }

  if (!session) {
    return (
      <p className="text-sm text-ink-muted">
        Sign in to manage plugins.{" "}
        <Link href="/login" className="font-semibold text-lavender underline">
          Login
        </Link>
      </p>
    );
  }

  if (!moneyFlag) {
    return (
      <p className="text-sm text-ink-muted">
        Money plugins are turned off for this account in Admin.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="animate-rise">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lavender">
          Plugins
        </p>
        <h1 className="mt-1 font-display text-[1.85rem] text-ink sm:text-4xl">
          Connect & automate
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Add inbox helpers here — Money stays a clean ledger. Bank mail lands
          as income, expense, or savings; unclear ones get smart labels (and
          stay editable).
        </p>
      </header>

      <Card className="animate-rise-delay space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-soft ring-1 ring-lavender-soft">
            <GmailMark className="h-9 w-9" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Gmail · Bank mail</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Connect the inbox with the{" "}
              <span className="font-medium text-ink">Money/Bank</span> label
              (BRAC alerts). Sync runs automatically every morning (~7:00
              Asia/Dhaka) and never double-books something you already added
              manually. Groceries (Shwapno / Agora / Prince Bazar…), ATM cash,
              wallets, and subscriptions are labeled intelligently — unclear
              merchants get an AI pass. When you Edit a name or category on{" "}
              <Link href="/money" className="font-semibold text-lavender underline">
                Money
              </Link>
              , the plugin remembers and uses that next time.
            </p>
          </div>
        </div>

        {gmailError ? (
          <div className="rounded-xl border border-danger/20 bg-danger-soft/80 px-3 py-2 text-sm font-medium text-danger">
            <p className="whitespace-pre-wrap break-words">{gmailError}</p>
            <button
              type="button"
              className="mt-2 text-xs font-semibold underline"
              onClick={() => setGmailError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {gmail?.connected ? (
          <div className="space-y-3">
            <p className="text-sm text-ink">
              Connected as{" "}
              <span className="font-semibold">{gmail.email}</span>
              {gmail.lastSyncAt ? (
                <span className="text-ink-muted">
                  {" "}
                  · last sync{" "}
                  {new Date(gmail.lastSyncAt).toLocaleString("en-BD", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {typeof gmail.lastSyncAdded === "number"
                    ? ` (+${gmail.lastSyncAdded})`
                    : ""}
                </span>
              ) : null}
            </p>
            <p className="text-xs text-ink-muted">
              Daily auto-sync ~7:00 AM Dhaka
              {gmail.lastAutoSyncDhakaDate
                ? ` · last auto ${gmail.lastAutoSyncDhakaDate}`
                : " · waiting for next morning run"}
              .
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={gmailBusy}
                onClick={() => void syncGmail()}
              >
                {gmailBusy ? "Working…" : "Sync bank mail"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={gmailBusy}
                onClick={() => void disconnectGmail()}
              >
                Disconnect
              </Button>
              <Link
                href="/money"
                className="inline-flex items-center rounded-2xl px-4 py-3.5 text-sm font-semibold text-lavender-deep ring-1 ring-lavender-mid/50"
              >
                Open Money
              </Link>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            className="relative z-10"
            disabled={gmailBusy}
            onClick={() => void connectGmail()}
          >
            {gmailBusy ? "Opening Google…" : "Connect Gmail"}
          </Button>
        )}
      </Card>

      <StickyToast
        ok={ok}
        error={error}
        onDismiss={() => {
          setOk(null);
          setError(null);
        }}
      />
    </div>
  );
}

export function PluginsView() {
  return (
    <PluginsInner />
  );
}
