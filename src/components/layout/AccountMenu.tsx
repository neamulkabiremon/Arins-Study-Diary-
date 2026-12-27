"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AvatarCropModal } from "@/components/layout/AvatarCropModal";
import {
  apiGetNudgePrefs,
  apiMe,
  apiSetNudgePrefs,
  apiUpdateAvatar,
  hasApiBaseUrl,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import {
  disableNotificationOptIn,
  notificationsOptedIn,
  requestNotificationOptIn,
} from "@/lib/local-reminders";
import { isDemoMode } from "@/lib/mode";
import { setAvatarDataUrl } from "@/lib/profile";
import {
  clearSession,
  getSessionUser,
  setSession,
  getToken,
  type SessionUser,
} from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";

function initials(name: string, email: string) {
  const base = name.trim() || email.split("@")[0] || "?";
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
}

export function AccountMenu() {
  const router = useRouter();
  const { weekly, demoMode, walletReady } = useDiary();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [notifyOn, setNotifyOn] = useState(false);
  const [planConfirmEmail, setPlanConfirmEmail] = useState(true);
  const [partnerNudgeOptIn, setPartnerNudgeOptIn] = useState(false);
  const [dayPartEmail, setDayPartEmail] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNotifyOn(notificationsOptedIn());
    if (open && hasApiBaseUrl() && getToken()) {
      void apiGetNudgePrefs()
        .then(({ prefs }) => {
          setPlanConfirmEmail(prefs.planConfirmEmail);
          setPartnerNudgeOptIn(prefs.partnerNudgeOptIn);
          setDayPartEmail(prefs.dayPartEmail !== false);
        })
        .catch(() => undefined);
    }
  }, [open]);

  useEffect(() => {
    const session = getSessionUser();
    setUser(session);
    setAvatar(session?.avatarDataUrl ?? null);

    if (!demoMode && hasApiBaseUrl() && getToken()) {
      void apiMe()
        .then(({ user: u }) => {
          const token = getToken();
          if (!token) return;
          const next: SessionUser = toSessionUser(u);
          setSession(token, next);
          setUser(next);
          setAvatar(u.avatarDataUrl ?? null);
          setAvatarDataUrl(u.avatarDataUrl ?? null);
        })
        .catch(() => undefined);
    }
  }, [demoMode]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const displayName =
    user?.displayName ||
    (user?.role === "emon"
      ? "Emon"
      : user
        ? "Arin Mahi"
        : demoMode
          ? "Arin Mahi"
          : "Guest");
  const email =
    user?.email ||
    (demoMode ? "demo@arins-diary.local" : "Sign in to sync");
  const balance = weekly.wallet.balance;
  const balanceLabel =
    walletReady || balance > 0 ? `${balance} pts` : "… pts";

  async function saveCroppedAvatar(dataUrl: string) {
    setCropFile(null);
    setPhotoBusy(true);
    try {
      setAvatar(dataUrl);
      setAvatarDataUrl(dataUrl);
      if (!demoMode && hasApiBaseUrl() && getToken()) {
        const { user: u } = await apiUpdateAvatar(dataUrl);
        const token = getToken();
        if (token) {
          const next: SessionUser = {
            id: u.id,
            role: u.role,
            email: u.email,
            displayName: u.displayName,
            avatarDataUrl: u.avatarDataUrl ?? dataUrl,
            features: u.features ?? user?.features,
          };
          setSession(token, next);
          setUser(next);
        }
      }
    } catch {
      /* ignore */
    } finally {
      setPhotoBusy(false);
    }
  }

  async function onRemovePhoto() {
    setAvatar(null);
    setAvatarDataUrl(null);
    if (!demoMode && hasApiBaseUrl() && getToken()) {
      try {
        const { user: u } = await apiUpdateAvatar(null);
        const token = getToken();
        if (token) {
          setSession(token, {
            id: u.id,
            role: u.role,
            email: u.email,
            displayName: u.displayName,
            avatarDataUrl: null,
            features: u.features ?? user?.features,
          });
          setUser({
            id: u.id,
            role: u.role,
            email: u.email,
            displayName: u.displayName,
            avatarDataUrl: null,
            features: u.features ?? user?.features,
          });
        }
      } catch {
        /* ignore */
      }
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex touch-manipulation items-center gap-2 rounded-full p-1 transition hover:bg-white/70"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Account menu"
      >
        <span className="hidden rounded-full bg-lavender-soft/90 px-3 py-1.5 text-xs font-bold text-lavender-deep sm:inline">
          {balanceLabel}
        </span>
        <span
          className={[
            "relative h-11 w-11 overflow-hidden rounded-full ring-2 ring-lavender/50 ring-offset-2 ring-offset-ivory transition group-hover:ring-lavender sm:h-10 sm:w-10",
            open ? "ring-lavender" : "",
          ].join(" ")}
        >
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatar}
              alt=""
              className="absolute inset-0 h-full w-full max-w-none object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-lavender to-lavender-deep text-sm font-bold text-white">
              {initials(displayName, email)}
            </span>
          )}
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Account"
          className="animate-menu-pop absolute right-0 top-[calc(100%+10px)] z-50 flex max-h-[min(36rem,calc(100dvh-4.5rem))] w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-lavender-soft bg-ink text-white shadow-soft"
        >
          <div className="shrink-0 border-b border-white/10 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
              Frogoday account
            </p>
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                className="relative h-14 w-14 shrink-0 touch-manipulation overflow-hidden rounded-full ring-2 ring-lavender/60"
                onClick={() => fileRef.current?.click()}
                title="Change photo"
              >
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatar}
                    alt=""
                    className="absolute inset-0 h-full w-full max-w-none object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-lavender text-base font-bold">
                    {initials(displayName, email)}
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[9px] font-semibold uppercase tracking-wide">
                  {photoBusy ? "…" : "Edit"}
                </span>
              </button>
              <div className="min-w-0">
                <p className="truncate font-display text-lg leading-tight">
                  {displayName}
                </p>
                <p className="mt-0.5 truncate text-sm text-white/65">{email}</p>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="px-4 py-3">
              <div className="flex items-center justify-between rounded-xl bg-white/8 px-3 py-2.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-white/50">
                    Points balance
                  </p>
                  <p className="mt-0.5 font-display text-2xl text-gold-soft">
                    {balance}
                    <span className="ml-1 text-sm font-sans font-semibold text-white/60">
                      pts
                    </span>
                  </p>
                </div>
                <Link
                  href="/rewards"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-lavender px-3 py-2 text-xs font-bold text-white transition hover:bg-lavender-deep"
                >
                  Rewards
                </Link>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                Earned {weekly.wallet.earned} · spent {weekly.wallet.spent} ·
                synced on every device
              </p>
            </div>

            <div className="flex flex-col gap-0.5 border-t border-white/10 px-2 py-2">
              <p className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">
                More
              </p>
              <Link
                href="/review"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
              >
                Weekly review
              </Link>
              <Link
                href="/life"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
              >
                Habits & goals
              </Link>
              <Link
                href="/together"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
              >
                {user?.partner
                  ? `Partner · ${user.partner.displayName.split(/\s+/)[0]}`
                  : "Invite a partner"}
              </Link>
              <Link
                href="/humanize"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
              >
                AI text humanizer
              </Link>
              {(user?.features?.money ?? true) ? (
                <>
                  <Link
                    href="/money"
                    onClick={() => setOpen(false)}
                    className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-gold-soft transition hover:bg-white/10"
                  >
                    Money tracker
                  </Link>
                  <Link
                    href="/plugins"
                    onClick={() => setOpen(false)}
                    className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-gold-soft transition hover:bg-white/10"
                  >
                    Plugins
                  </Link>
                </>
              ) : null}
              {user?.role === "emon" ? (
                <Link
                  href="/emon"
                  onClick={() => setOpen(false)}
                  className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-gold-soft transition hover:bg-white/10"
                >
                  Admin portal
                </Link>
              ) : null}
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
                onClick={() => fileRef.current?.click()}
              >
                {avatar ? "Change profile photo" : "Set profile photo"}
              </button>
              {avatar ? (
                <button
                  type="button"
                  className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/70 transition hover:bg-white/10"
                  onClick={() => void onRemovePhoto()}
                >
                  Remove photo
                </button>
              ) : null}
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
                onClick={() => {
                  void (async () => {
                    if (notifyOn) {
                      disableNotificationOptIn();
                      setNotifyOn(false);
                    } else {
                      const ok = await requestNotificationOptIn();
                      setNotifyOn(ok);
                    }
                  })();
                }}
              >
                {notifyOn
                  ? "Browser reminders · on"
                  : "Enable browser reminders"}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
                onClick={() => {
                  const next = !dayPartEmail;
                  setDayPartEmail(next);
                  void apiSetNudgePrefs({ dayPartEmail: next }).catch(() =>
                    setDayPartEmail(!next),
                  );
                }}
              >
                Good morning / night · {dayPartEmail ? "on" : "off"}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
                onClick={() => {
                  const next = !planConfirmEmail;
                  setPlanConfirmEmail(next);
                  void apiSetNudgePrefs({ planConfirmEmail: next }).catch(
                    () => setPlanConfirmEmail(!next),
                  );
                }}
              >
                Plan email nudge · {planConfirmEmail ? "on" : "off"}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-white/90 transition hover:bg-white/10"
                onClick={() => {
                  const next = !partnerNudgeOptIn;
                  setPartnerNudgeOptIn(next);
                  void apiSetNudgePrefs({ partnerNudgeOptIn: next }).catch(
                    () => setPartnerNudgeOptIn(!next),
                  );
                }}
              >
                Partner plan nudge · {partnerNudgeOptIn ? "on" : "off"}
              </button>
              <p className="px-3 pb-2 text-[10px] leading-relaxed text-white/40">
                Morning ~7am · night ~10pm Dhaka. Partner nudge only if both turn it on.
              </p>
            </div>
          </div>

          {!isDemoMode() ? (
            <div className="shrink-0 border-t border-white/10 bg-ink px-2 py-2">
              <button
                type="button"
                className="min-h-11 w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-blush transition hover:bg-white/10"
                onClick={() => {
                  clearSession();
                  setOpen(false);
                  router.replace("/login");
                }}
              >
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <input
        aria-label="Choose profile photo" ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          e.target.value = "";
          if (file?.type.startsWith("image/")) {
            setOpen(false);
            setCropFile(file);
          }
        }}
      />

      {cropFile ? (
        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(dataUrl) => void saveCroppedAvatar(dataUrl)}
        />
      ) : null}
    </div>
  );
}
