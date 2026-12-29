"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LavenderSprig } from "@/components/illustrations/Lavender";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { DuoLeaderboard } from "@/components/together/DuoLeaderboard";
import { MemoriesGallery } from "@/components/together/MemoriesGallery";
import { MemoriesTimeline } from "@/components/together/MemoriesTimeline";
import { FrogAccess } from "./FrogAccess";
import { StudyPresence } from "@/components/together/StudyPresence";
import { UsWeekDigest } from "@/components/together/UsWeekDigest";
import { PartnerInviteCard } from "@/components/together/PartnerInviteCard";
import { NotesView } from "@/components/notes/NotesView";
import { Tag } from "@/components/ui/Tag";
import { apiGetPartnerToday, hasApiBaseUrl } from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { isDemoMode } from "@/lib/mode";
import { getSessionUser } from "@/lib/session";

type Tab = "tasks" | "notes" | "memories" | "board";

type PartnerPayload = Awaited<ReturnType<typeof apiGetPartnerToday>>;

function relativeAgo(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return "just now";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function Avatar({
  src,
  name,
  size = "md",
  ring,
}: {
  src?: string | null;
  name: string;
  size?: "md" | "lg";
  ring?: string;
}) {
  const dim = size === "lg" ? "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]" : "h-12 w-12";
  return (
    <span
      className={[
        "relative shrink-0 overflow-hidden rounded-full bg-lavender text-sm font-bold text-white",
        dim,
        ring ?? "ring-2 ring-white",
      ].join(" ")}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

function TogetherInner() {
  const router = useRouter();
  const search = useSearchParams();
  const rawTab = search.get("tab");
  const tab: Tab =
    rawTab === "notes"
      ? "notes"
      : rawTab === "memories"
        ? "memories"
        : rawTab === "board"
          ? "board"
          : "tasks";
  const me = getSessionUser();
  const { weekly, notes, walletReady } = useDiary();
  const [data, setData] = useState<PartnerPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const setTab = (next: Tab) => {
    const href =
      next === "notes"
        ? "/together?tab=notes"
        : next === "memories"
          ? "/together?tab=memories"
          : next === "board"
            ? "/together?tab=board"
            : "/together";
    router.replace(href, { scroll: false });
  };

  const load = useCallback(async () => {
    setError(null);
    if (isDemoMode() || !hasApiBaseUrl()) {
      setData(null);
      setLoading(false);
      setError("Sign in (live mode) to see each other’s Today.");
      return;
    }
    try {
      const session=await apiGetPartnerToday();setData(session?.partner?.displayName?session:null);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : "Could not load partner");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onVis = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
      window.clearInterval(poll);
    };
  }, [load]);

  const myName =
    me?.displayName?.split(/\s+/)[0] ||
    (me?.role === "emon" ? "Emon" : me?.role === "arin" ? "Arin" : "You");
  const partnerName =
    data?.partner.displayName.split(/\s+/)[0] ??
    me?.partner?.displayName?.split(/\s+/)[0] ??
    "Partner";
  const partnerFull =
    data?.partner.displayName ?? me?.partner?.displayName ?? partnerName;
  const hasPartner = Boolean(data?.partner || me?.partner);

  const done = data?.plan
    ? data.plan.tasks.filter((t) => t.completed).length
    : 0;
  const total = data?.plan?.tasks.length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const latestFromPartner = useMemo(() => {
    const role = me?.role ?? "arin";
    return notes.find((n) =>
      n.authorRole
        ? n.authorRole !== role
        : n.createdBy !== (me?.id ?? role),
    );
  }, [me?.id, me?.role, notes]);

  if(!hasPartner&&!loading)return <div className="mx-auto max-w-xl space-y-4"><h1 className="font-display text-3xl">Together</h1><p>Planning solo works too. Invite someone you trust to share activity, plans and encouragement.</p>{error&&<p role="alert">{error}</p>}<PartnerInviteCard/></div>;
  return (
    <div className="mx-auto max-w-2xl space-y-4">

      {/* Compact duo hero — progress + cheer above the fold */}
      <section className="relative overflow-hidden rounded-[1.35rem] bg-gradient-to-br from-lavender-soft via-[#f7f0fb] to-gold-soft/40 px-4 py-4 sm:px-5 sm:py-4">
        <div className="pointer-events-none absolute -right-2 top-1 opacity-60">
          <LavenderSprig className="h-12 w-7" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <PipMascotGif size="sm" mood="love" className="shrink-0" />
            <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-lavender-deep">
              Together
            </p>
            <h1 className="font-display text-2xl leading-tight text-ink sm:text-[1.75rem]">
              {myName} &amp; {partnerName}
            </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Avatar
              src={me?.avatarDataUrl}
              name={myName}
              ring="ring-2 ring-white shadow-card"
            />
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-lavender-deep shadow-card"
              aria-hidden
            >
              <HeartMini />
            </span>
            <Avatar
              src={data?.partner.avatarDataUrl}
              name={partnerFull}
              ring="ring-2 ring-white shadow-card"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-lavender-deep">
            Banks · You {walletReady ? weekly.wallet.balance : "…"} ·{" "}
            {partnerName} {data?.wallet.balance ?? "—"}
            {!loading && total > 0 ? ` · ${partnerName} ${done}/${total}` : ""}
          </p>
          <button
            type="button"
            onClick={() => setTab("notes")}
            className="rounded-full bg-lavender px-3.5 py-1.5 text-xs font-bold text-white shadow-soft transition hover:bg-lavender-deep"
          >
            Cheer {partnerName}
          </button>
        </div>

        {!loading && total > 0 ? (
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/70">
            <div
              className="h-full rounded-full bg-lavender transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => router.push("/date")}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/85 px-3.5 py-3 text-left shadow-card ring-1 ring-white/80 transition hover:bg-white"
        >
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-lavender-deep">
              Together
            </span>
            <span className="mt-0.5 block text-sm font-semibold text-ink">
              Plan our date — one question at a time
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-lavender px-3 py-1 text-xs font-bold text-white">
            Open
          </span>
        </button>
      </section>

      {latestFromPartner && tab === "tasks" ? (
        <blockquote className="rounded-xl border-l-4 border-lavender bg-white/70 px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-lavender-deep">
            From {partnerName}
          </p>
          <p className="mt-0.5 font-display text-sm italic text-ink line-clamp-2">
            &ldquo;{latestFromPartner.body}&rdquo;
          </p>
        </blockquote>
      ) : null}

      <div
        role="tablist"
        aria-label="Together sections"
        className="flex gap-1 rounded-full bg-lavender-soft/70 p-1"
      >
        {(
          [
            {
              id: "tasks" as const,
              label: `${partnerName}'s Today`,
              short: "Today",
            },
            { id: "board" as const, label: "Leaderboard", short: "Board" },
            { id: "notes" as const, label: "Notes", short: "Notes" },
            { id: "memories" as const, label: "Memories", short: "Photos" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-label={t.label}
            onClick={() => setTab(t.id)}
            className={[
              "flex-1 rounded-full px-2 py-2.5 text-xs font-bold transition sm:px-4 sm:text-sm",
              tab === t.id
                ? "bg-white text-lavender-deep shadow-card"
                : "text-ink-muted hover:text-ink",
            ].join(" ")}
          >
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {tab === "notes" ? (
        <NotesView embedded />
      ) : tab === "memories" ? (
        <div className="space-y-8">
          <MemoriesTimeline />
          <MemoriesGallery who="partner" />
        </div>
      ) : tab === "board" ? (
        <div className="space-y-5">
          <UsWeekDigest />
          <DuoLeaderboard />
        </div>
      ) : (
        <>
          {data?.access && <FrogAccess key={data.partner.id} name={partnerName} partner={data.partner.id} access={data.access} reload={load} />}
          {data ? (
            <StudyPresence
              partnerName={partnerName}
              partnerFocus={data.partner.focusStatus}
              onChanged={() => void load()}
            />
          ) : null}
          {loading ? (
            <p className="text-sm text-ink-muted">Loading…</p>
          ) : null}
          {error ? (
            <p
              className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          {data ? (
            <div className="space-y-5">
              <section className="rounded-2xl bg-card px-5 py-4 shadow-card ring-1 ring-lavender-soft/80">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg text-ink">
                      {partnerFull}
                    </p>
                    <p className="text-sm text-ink-muted">
                      <span className="font-semibold text-lavender-deep">
                        {data.wallet.balance} pts
                      </span>
                      {data.partner.streak
                        ? ` · ${data.partner.streak}-day streak`
                        : ""}
                      {data.dateClaimedThisMonth
                        ? " · date claimed this month"
                        : ` · ${data.wallet.balance}/${data.extraDateCost} toward date`}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {[
                        data.partner.mood
                          ? `Mood: ${data.partner.mood}`
                          : null,
                        data.partner.focusStatus
                          ? `In focus until ${new Date(data.partner.focusStatus.endsAt).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Dhaka" })}`
                          : null,
                        data.pulse?.lastCompletedTitle
                          ? `Checked “${data.pulse.lastCompletedTitle}” · ${relativeAgo(data.pulse.lastCompletedAt) ?? ""}`
                          : relativeAgo(data.partner.lastActive)
                            ? `Active ${relativeAgo(data.partner.lastActive)}`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {total > 0 ? (
                    <div className="text-right">
                      <p className="font-display text-2xl text-lavender-deep">
                        {pct}%
                      </p>
                      <p className="text-[11px] font-semibold text-ink-muted">
                        {done}/{total} done
                      </p>
                    </div>
                  ) : null}
                </div>
                {total > 0 ? (
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-lavender-soft">
                    <div
                      className="h-full rounded-full bg-lavender transition-[width] duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                ) : null}
              </section>

              {data.access?.theirs.state==="shared" && <section>
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg text-ink">
                    Today&apos;s list
                  </h2>
                  <p className="text-xs text-ink-muted">{data.planDate}</p>
                </div>

                {!data.plan ? (
                  <div className="rounded-2xl bg-lavender-soft/35 px-5 py-8 text-center">
                    <p className="font-display text-lg text-lavender-deep">
                      Quiet day so far
                    </p>
                    <p className="mt-2 text-sm text-ink-muted">
                      {partnerName} hasn&apos;t confirmed a plan yet. Send a note
                      to nudge them gently.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab("notes")}
                      className="mt-4 inline-flex rounded-full bg-lavender px-4 py-2 text-sm font-bold text-white"
                    >
                      Write a note
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-lavender-soft/80 overflow-hidden rounded-2xl bg-white ring-1 ring-lavender-soft/70">
                    {[...data.plan.tasks]
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((t) => (
                        <li
                          key={t.id}
                          className="flex items-start gap-3 px-4 py-3.5"
                        >
                          <span
                            className={[
                              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                              t.completed
                                ? "bg-leaf text-white"
                                : t.isFrog
                                  ? "bg-lavender text-white"
                                  : "bg-lavender-soft text-lavender-deep",
                            ].join(" ")}
                            aria-hidden
                          >
                            {t.completed ? "✓" : t.isFrog ? "F" : ""}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className={[
                                "text-sm font-semibold",
                                t.completed
                                  ? "text-ink-muted line-through"
                                  : "text-ink",
                              ].join(" ")}
                            >
                              {t.title}
                            </p>
                            {t.tags.length ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {t.tags.map((tag) => (
                                  <Tag key={tag} tag={tag} />
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
              </section>}

              <p className="text-center text-sm text-ink-muted">
                Cheer them on in{" "}
                <button
                  type="button"
                  onClick={() => setTab("notes")}
                  className="font-semibold text-lavender-deep underline"
                >
                  Notes
                </button>
                — they&apos;ll get an email.
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function HeartMini() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M12 20s-7-4.35-7-9a3.7 3.7 0 0 1 7-1.7A3.7 3.7 0 0 1 19 11c0 4.65-7 9-7 9z" />
    </svg>
  );
}

export function TogetherView() {
  return (
    <Suspense fallback={<p className="text-sm text-ink-muted">Opening Together…</p>}>
      <TogetherInner />
    </Suspense>
  );
}
