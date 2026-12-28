"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  apiCreatePartnerInvite,
  apiGetPartnerInvite,
  apiRevokePartnerInvite,
  apiUnlinkPartner,
  hasApiBaseUrl,
} from "@/lib/api";
import { getSessionUser, getToken, setSession } from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";
import { apiMe } from "@/lib/api";

export function PartnerInviteCard() {
  const session = getSessionUser();
  const [link, setLink] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(
    session?.partner?.displayName ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const legacy = session?.role === "arin" || session?.role === "emon";

  const refresh = useCallback(async () => {
    if (!hasApiBaseUrl() || !getToken()) return;
    try {
      const data = await apiGetPartnerInvite();
      if (data.partner) {
        setPartnerName(data.partner.displayName);
        setLink(null);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function createInvite() {
    setBusy(true);
    setError(null);
    try {
      const { link: next } = await apiCreatePartnerInvite();
      setLink(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create invite");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy — select the link manually.");
    }
  }

  async function revoke() {
    setBusy(true);
    try {
      await apiRevokePartnerInvite();
      setLink(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke");
    } finally {
      setBusy(false);
    }
  }

  async function unlink() {
    if (!confirm("Unlink your partner? You can invite again later.")) return;
    setBusy(true);
    try {
      await apiUnlinkPartner();
      const token = getToken();
      if (token) {
        const { user } = await apiMe();
        setSession(token, toSessionUser({ ...user, partner: null, partnerId: null }));
      }
      setPartnerName(null);
      setLink(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlink");
    } finally {
      setBusy(false);
    }
  }

  if (legacy && partnerName) {
    return null;
  }

  return (
    <section className="rounded-[1.35rem] border border-lavender-soft/70 bg-card/90 p-4 shadow-soft sm:p-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-lavender-deep">
        Partner
      </p>
      {partnerName ? (
        <>
          <h2 className="mt-1 font-display text-xl text-ink">
            Paired with {partnerName}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            You share Today, notes, focus, and memories.
          </p>
          {!legacy ? (
            <Button
              variant="ghost"
              className="mt-3 !px-0"
              disabled={busy}
              onClick={() => void unlink()}
            >
              Unlink partner
            </Button>
          ) : null}
        </>
      ) : (
        <>
          <h2 className="mt-1 font-display text-xl text-ink">
            Invite your partner
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Anyone with this invite can accept it. A linked partner can see activity, today’s tasks and notebook images depending on your preferences. Review sharing in More before sending the link.
          </p>
          {link ? (
            <div className="mt-3 space-y-2">
              <p className="break-all rounded-xl bg-ivory px-3 py-2 text-xs text-ink">
                {link}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => void copyLink()}>
                  {copied ? "Copied" : "Copy link"}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void revoke()}
                >
                  Revoke
                </Button>
              </div>
            </div>
          ) : (
            <Button
              className="mt-3"
              disabled={busy || legacy}
              onClick={() => void createInvite()}
            >
              {legacy
                ? "You’re already paired (legacy duo)"
                : busy
                  ? "Creating…"
                  : "Create invite link"}
            </Button>
          )}
        </>
      )}
      {error ? (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
