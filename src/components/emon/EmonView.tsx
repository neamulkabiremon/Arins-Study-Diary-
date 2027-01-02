"use client";

import VoiceLimits from "./VoiceLimits";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  apiCancelReward,
  apiCreateNote,
  apiFulfillReward,
  apiGetEmonDashboard,
  apiSetFeatureFlags,
  apiUpload,
  hasApiBaseUrl,
  type EmonDashboardClaim,
  type EmonDashboardPerson,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { REWARD_LABELS } from "@/lib/reward-rules";
import { getSessionUser, getToken, setSession } from "@/lib/session";
import type { MoodKind, RewardChoice } from "@/lib/types";

const MOOD_LABEL: Record<MoodKind, string> = {
  tired: "Tired",
  okay: "Okay",
  sharp: "Sharp",
};

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-GB", {
      timeZone: "Asia/Dhaka",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function relativeAgo(iso: string | null | undefined): string {
  if (!iso) return "offline";
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return "just now";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function choiceLabel(choice: string) {
  return (
    REWARD_LABELS[choice as RewardChoice] ??
    choice.replace(/_/g, " ")
  );
}

function PersonCard({
  person,
  onToggleFeature,
  toggling,
}: {
  person: EmonDashboardPerson;
  onToggleFeature: (
    userId: string,
    key: "money" | "rewards" | "diary" | "interview" | "awsExam" | "hsc" | "french",
    value: boolean,
  ) => void;
  toggling: boolean;
}) {
  const pct =
    person.today.total > 0
      ? Math.round((person.today.done / person.today.total) * 100)
      : 0;
  const features = {
    money: person.features?.money ?? true,
    rewards: person.features?.rewards ?? true,
    diary: person.features?.diary ?? true,
    interview:person.features?.interview??true,
    french: person.features?.french ?? true,
    hsc: person.features?.hsc ?? true,
    awsExam:person.features?.awsExam??true,
  };
  return (
    <article className="rounded-2xl bg-card p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-lavender text-sm font-bold text-white">
          {person.avatarDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={person.avatarDataUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              {person.displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl text-ink">
              {person.displayName}
            </h3>
            <p className="text-xs text-ink-muted">
              {relativeAgo(person.lastActive)}
            </p>
          </div>
          <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-lavender-deep">
            {person.role}
            {person.mood ? ` · ${MOOD_LABEL[person.mood]}` : ""}
            {person.streak > 0 ? ` · ${person.streak}-day streak` : ""}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-lavender-soft/45 px-3 py-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-lavender-deep">
          Feature switches
        </p>
        <div className="mt-2 space-y-2">
          {(
            [
              ["money", "Money tracker"],
              ["rewards", "Rewards"],
              ["diary", "Diary / Plan"],
              ["interview","France interview practice"],
              ["french","French language · A1"],
              ["hsc","HSC 2027 · Science"],
              ["awsExam","AWS GenAI exam practice"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 text-sm text-ink"
            >
              <span>{label}</span>
              <button
                type="button"
                disabled={toggling}
                onClick={() =>
                  onToggleFeature(person.id, key, !features[key])
                }
                className={[
                  "relative h-7 w-12 rounded-full transition",
                  features[key] ? "bg-lavender" : "bg-ink-muted/35",
                ].join(" ")}
                aria-pressed={features[key]}
                aria-label={`${label} ${features[key] ? "on" : "off"}`}
              >
                <span
                  className={[
                    "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition",
                    features[key] ? "left-5" : "left-0.5",
                  ].join(" ")}
                />
              </button>
            </label>
          ))}
        </div>
      </div>

      <VoiceLimits key={person.id} id={person.id}/>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-lavender-soft/50 px-2 py-2.5">
          <p className="font-display text-xl text-ink">
            {person.wallet.balance}
          </p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            pts
          </p>
        </div>
        <div className="rounded-xl bg-lavender-soft/50 px-2 py-2.5">
          <p className="font-display text-xl text-ink">{person.weekStars}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            stars
          </p>
        </div>
        <div className="rounded-xl bg-lavender-soft/50 px-2 py-2.5">
          <p className="font-display text-xl text-ink">{person.monthEarned}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            month
          </p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-ink">
            Today ·{" "}
            {person.today.hasPlan
              ? `${person.today.done}/${person.today.total}`
              : "no plan"}
          </span>
          <span className="text-ink-muted">
            {person.today.studyStar
              ? "★ Study Star"
              : person.today.score
                ? `${person.today.score} pts`
                : ""}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-lavender-soft">
          <div
            className="h-full rounded-full bg-lavender transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </article>
  );
}

function ClaimRow({
  claim,
  ownerName,
  busy,
  onFulfill,
  onCancel,
}: {
  claim: EmonDashboardClaim;
  ownerName: string;
  busy: boolean;
  onFulfill: (id: string, withPhoto?: boolean) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <li className="rounded-2xl border border-lavender-soft/80 bg-white/80 px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            {choiceLabel(claim.choice)}
            {claim.tkAmount ? ` · ${claim.tkAmount} Tk` : ""}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {ownerName}
            {claim.pointsSpent ? ` · −${claim.pointsSpent} pts` : ""}
            {" · "}
            {formatWhen(claim.claimedAt)}
          </p>
          {claim.paymentMethod || claim.paymentNumber ? (
            <p className="mt-1 text-xs font-medium text-lavender-deep">
              {(claim.paymentMethod || "pay").toUpperCase()}{" "}
              {claim.paymentNumber}
            </p>
          ) : null}
          {claim.note ? (
            <p className="mt-1 text-sm text-ink">{claim.note}</p>
          ) : null}
          {claim.datePlan ? (
            <p className="mt-1 text-sm text-ink">
              {claim.datePlan.activity} · {claim.datePlan.whenText}
              {claim.datePlan.place ? ` · ${claim.datePlan.place}` : ""}
            </p>
          ) : null}
        </div>
        {claim.fulfilled ? (
          <span className="shrink-0 rounded-full bg-leaf/15 px-3 py-1 text-xs font-bold text-leaf">
            Done
          </span>
        ) : (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              variant="secondary"
              className="!px-3 !py-2 text-xs"
              disabled={busy}
              onClick={() => onFulfill(claim.id)}
            >
              Mark done
            </Button>
            <Button
              variant="ghost"
              className="!px-3 !py-2 text-xs"
              disabled={busy}
              onClick={() => onFulfill(claim.id, true)}
            >
              + photo
            </Button>
            <Button
              variant="danger"
              className="!px-3 !py-2 text-xs"
              disabled={busy}
              onClick={() => onCancel(claim.id)}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

const ADMIN_CACHE_KEY = "arin-emon-dashboard-v1";

function readAdminCache(): Awaited<
  ReturnType<typeof apiGetEmonDashboard>
> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Awaited<ReturnType<typeof apiGetEmonDashboard>>;
  } catch {
    return null;
  }
}

export function EmonView() {
  const router = useRouter();
  const session = getSessionUser();
  const { demoMode, addNote, fulfillClaim, refreshLive } = useDiary();
  const [data, setData] = useState<Awaited<
    ReturnType<typeof apiGetEmonDashboard>
  > | null>(() => readAdminCache());
  const [loading, setLoading] = useState(() => !readAdminCache());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const [noteBody, setNoteBody] = useState("");
  const [noteSending, setNoteSending] = useState(false);
  const [tab, setTab] = useState<"open" | "recent">("open");
  const [featureBusy, setFeatureBusy] = useState(false);

  const allowed = session?.role === "emon" || demoMode;

  const load = useCallback(async () => {
    if (!hasApiBaseUrl() || demoMode) {
      setLoading(false);
      return;
    }
    setRefreshing(true);
    try {
      const next = await apiGetEmonDashboard();
      setData(next);
      try {
        sessionStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load admin dashboard",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [demoMode]);

  useEffect(() => {
    if (!allowed) {
      router.replace("/today");
      return;
    }
    void load();
    const id = window.setInterval(() => void load(), 45_000);
    return () => window.clearInterval(id);
  }, [allowed, load, router]);

  const peopleById = useMemo(() => {
    const map = new Map<string, EmonDashboardPerson>();
    for (const p of data?.people ?? []) map.set(p.id, p);
    return map;
  }, [data?.people]);

  const openClaims = data?.openClaims ?? data?.claims ?? [];
  const recentClaims = data?.recentClaims ?? [];
  const list = tab === "open" ? openClaims : recentClaims;

  async function markFulfilled(id: string, withPhoto?: boolean) {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    try {
      let photoFileId: string | undefined;
      if (withPhoto && !demoMode && hasApiBaseUrl()) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        const file = await new Promise<File | null>((resolve) => {
          input.onchange = () => resolve(input.files?.[0] ?? null);
          input.click();
        });
        if (file) {
          const up = await apiUpload(file, undefined, "fulfillment");
          photoFileId = up.fileId ?? up.path;
        }
      }
      if (!demoMode && hasApiBaseUrl()) {
        await apiFulfillReward(id, photoFileId);
      }
      fulfillClaim(id);
      await load();
      void refreshLive();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fulfill");
    } finally {
      setBusyId(null);
    }
  }

  async function cancelClaim(id: string) {
    if (busyId) return;
    setPendingCancelId(id);
  }

  async function confirmCancelClaim() {
    const id = pendingCancelId;
    if (!id || busyId) return;
    setPendingCancelId(null);
    setBusyId(id);
    setError(null);
    try {
      if (!demoMode && hasApiBaseUrl()) {
        await apiCancelReward(id);
      }
      await load();
      void refreshLive();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFeature(
    userId: string,
    key: "money" | "rewards" | "diary" | "interview" | "awsExam" | "hsc" | "french",
    value: boolean,
  ) {
    if (featureBusy || !data) return;
    const person = data.people.find((p) => p.id === userId);
    if (!person) return;
    const next = {
      money: person.features?.money ?? true,
      rewards: person.features?.rewards ?? true,
      diary: person.features?.diary ?? true,
    interview:person.features?.interview??true,
    french: person.features?.french ?? true,
    hsc: person.features?.hsc ?? true,
    awsExam:person.features?.awsExam??true,
      [key]: value,
    };
    setFeatureBusy(true);
    setError(null);
    // Optimistic UI
    setData({
      ...data,
      people: data.people.map((p) =>
        p.id === userId ? { ...p, features: next } : p,
      ),
    });
    try {
      if (!demoMode && hasApiBaseUrl()) {
        await apiSetFeatureFlags(userId, next);
      }
      const me = getSessionUser();
      const token = getToken();
      if (me && token && me.id === userId) {
        setSession(token, { ...me, features: next });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update features");
      await load();
    } finally {
      setFeatureBusy(false);
    }
  }

  async function saveNote() {
    const text = noteBody.trim();
    if (!text || noteSending) return;
    setNoteSending(true);
    setError(null);
    try {
      if (!demoMode && hasApiBaseUrl()) {
        await apiCreateNote(text);
      }
      addNote(text, {
        authorRole: "emon",
        authorName: session?.displayName ?? "Emon",
        createdBy: session?.id ?? "emon",
      });
      setNoteBody("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send note");
    } finally {
      setNoteSending(false);
    }
  }

  if (!allowed) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lavender-deep">
            Admin
          </p>
          <h1 className="font-display text-3xl text-ink">Control panel</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Progress, feature switches, withdrawals — for you only.
            {data?.planDate ? ` · ${data.planDate}` : ""}
          </p>
        </div>
        <Button
          variant="secondary"
          className="!py-2.5 text-xs"
          onClick={() => void load()}
          disabled={loading || refreshing}
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </Button>
      </header>

      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {loading && !data ? (
        <section className="grid gap-4 sm:grid-cols-2" aria-busy="true">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl bg-lavender-soft/50"
            />
          ))}
        </section>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2">
        {(data?.people ?? []).map((p) => (
          <PersonCard
            key={p.id}
            person={p}
            toggling={featureBusy}
            onToggleFeature={(userId, key, value) =>
              void toggleFeature(userId, key, value)
            }
          />
        ))}
        {!data?.people?.length && !loading ? (
          <p className="text-sm text-ink-muted sm:col-span-2">
            No people loaded yet.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-ink">Withdrawals & claims</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {openClaims.length} waiting
              {openClaims.some((c) => c.choice === "cash")
                ? " · includes cash"
                : ""}
            </p>
          </div>
          <div className="flex rounded-full bg-lavender-soft/60 p-1">
            {(
              [
                ["open", "Open"],
                ["recent", "Recent"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={[
                  "rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                  tab === id
                    ? "bg-lavender text-white shadow-soft"
                    : "text-ink-muted hover:text-ink",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-4 space-y-3">
          {list.map((c) => (
            <ClaimRow
              key={c.id}
              claim={c}
              ownerName={
                peopleById.get(c.ownerId)?.displayName ?? "Someone"
              }
              busy={busyId === c.id}
              onFulfill={(id, withPhoto) => void markFulfilled(id, withPhoto)}
              onCancel={(id) => void cancelClaim(id)}
            />
          ))}
          {list.length === 0 ? (
            <li className="rounded-xl bg-lavender-soft/40 px-4 py-6 text-center text-sm text-ink-muted">
              {tab === "open"
                ? "No open claims — inbox clear."
                : "No recent claims yet."}
            </li>
          ) : null}
        </ul>
      </section>

      <section className="rounded-2xl bg-card p-5 shadow-card">
        <h2 className="font-display text-xl text-ink">Quick note to Arin</h2>
        <textarea
          value={noteBody}
          onChange={(e) => setNoteBody(e.target.value)}
          maxLength={500}
          rows={3}
          className="mt-3 w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2 text-sm"
          placeholder="Proud of you · tea ready when you finish…"
        />
        <Button
          className="mt-3"
          disabled={!noteBody.trim() || noteSending}
          onClick={() => void saveNote()}
        >
          {noteSending ? "Sending…" : "Send note"}
        </Button>
        {(data?.notes?.length ?? 0) > 0 ? (
          <ul className="mt-4 space-y-2 border-t border-lavender-soft/70 pt-4">
            {data!.notes.slice(0, 6).map((n) => (
              <li key={n.id} className="text-sm text-ink">
                <span className="font-semibold text-lavender-deep">
                  {n.authorName || (n.authorRole === "arin" ? "Arin" : "Emon")}
                </span>
                <span className="text-ink-muted"> · {formatWhen(n.createdAt)}</span>
                <p className="mt-0.5 text-ink-muted">{n.body}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <ConfirmDialog
        open={Boolean(pendingCancelId)}
        title="Cancel claim?"
        body="Points will return to their wallet. This cannot be undone."
        confirmLabel="Cancel claim"
        cancelLabel="Keep"
        danger
        busy={Boolean(busyId)}
        onCancel={() => setPendingCancelId(null)}
        onConfirm={() => void confirmCancelClaim()}
      />
    </div>
  );
}
