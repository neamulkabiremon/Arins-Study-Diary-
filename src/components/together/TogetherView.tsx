"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  const dim =
    size === "lg" ? "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]" : "h-9 w-9";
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
      const session = await apiGetPartnerToday();
      setData(session?.partner?.displayName ? session : null);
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
      n.authorRole ? n.authorRole !== role : n.createdBy !== (me?.id ?? role),
    );
  }, [me?.id, me?.role, notes]);

  if (!hasPartner && !loading)
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-3xl">Together</h1>
        <p>
          Planning solo works too. Invite someone you trust to share activity,
          plans and encouragement.
        </p>
        {error && <p role="alert">{error}</p>}
        <PartnerInviteCard />
      </div>
    );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl break-words">
          {myName} &amp; {partnerName}
        </h1>
        <div className="flex shrink-0 -space-x-2">
          <Avatar src={me?.avatarDataUrl} name={myName} />
          <Avatar src={data?.partner.avatarDataUrl} name={partnerFull} />
        </div>
      </header>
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
          <DuoLeaderboard />
          <UsWeekDigest />
        </div>
      ) : (
        <>
          {loading ? <p className="text-sm text-ink-muted">Loading…</p> : null}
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
              {data.access?.theirs.state === "shared" && (
                <section>
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-lg text-ink">
                      {partnerName}’s Frog list
                    </h2>
                    <p className="text-xs text-ink-muted">
                      {total
                        ? done + "/" + total + " done · " + pct + "%"
                        : data.planDate}
                    </p>
                  </div>

                  {total > 0 && (
                    <div className="mb-3 h-2 rounded-full bg-lavender-soft">
                      <div
                        className="h-full rounded-full bg-leaf"
                        style={{ width: pct + "%" }}
                      />
                    </div>
                  )}
                  {!total || !data.plan ? (
                    <div className="rounded-2xl bg-lavender-soft/35 px-5 py-8 text-center">
                      <p className="font-display text-lg text-lavender-deep">
                        No tasks yet
                      </p>
                      <p className="mt-2 text-sm text-ink-muted">
                        There are no confirmed tasks to show today.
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
                        .sort(
                          (a, b) =>
                            Number(b.isFrog) - Number(a.isFrog) ||
                            a.sortOrder - b.sortOrder,
                        )
                        .map((t) => (
                          <li
                            key={t.id}
                            className={
                              "flex items-start gap-3 px-4 py-3.5 " +
                              (t.isFrog ? "bg-lavender-soft/55" : "")
                            }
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
                                {t.isFrog && (
                                  <span className="mr-2 text-xs uppercase text-lavender-deep">
                                    Frog
                                  </span>
                                )}
                                <span className="break-words">{t.title}</span>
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
                </section>
              )}

              {data.access?.theirs.state === "private" && (
                <p className="text-sm text-ink-muted">
                  {partnerName}’s list is private. Ask for access below.
                </p>
              )}
              {data.access && (
                <FrogAccess
                  key={data.partner.id}
                  name={partnerName}
                  partner={data.partner.id}
                  access={data.access}
                  reload={load}
                />
              )}
              <div className="flex items-center justify-between gap-2 text-sm">
                <button className="tool" onClick={() => setTab("notes")}>
                  Cheer {partnerName} →
                </button>
                <button className="tool" onClick={() => router.push("/date")}>
                  Plan a date →
                </button>
              </div>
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

              <details className="text-sm">
                <summary className="cursor-pointer py-2 font-semibold text-lavender-deep">
                  Study presence ·{" "}
                  {data.partner.focusStatus ? "In focus" : "View status"}
                </summary>
                <p className="mb-2 text-xs text-ink-muted">
                  {partnerName} · {data.partner.streak ?? 0} day streak
                  {data.partner.mood && " · Mood " + data.partner.mood}
                  {data.partner.lastActive &&
                    " · Last active " +
                      new Date(data.partner.lastActive).toLocaleString(
                        "en-GB",
                        {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Dhaka",
                        },
                      )}
                </p>
                <StudyPresence
                  partnerName={partnerName}
                  partnerFocus={data.partner.focusStatus}
                  onChanged={() => void load()}
                />
              </details>
              <p className="text-xs text-ink-muted">
                Points · You {walletReady ? weekly.wallet.balance : "…"} ·{" "}
                {partnerName} {data.wallet.balance}
              </p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function TogetherView() {
  return (
    <Suspense
      fallback={<p className="text-sm text-ink-muted">Opening Together…</p>}
    >
      <TogetherInner />
    </Suspense>
  );
}
