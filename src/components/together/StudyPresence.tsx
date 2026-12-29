"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { apiFocus, hasApiBaseUrl } from "@/lib/api";
import type { FocusStatus } from "@/lib/types";

function remainingLabel(endsAt: string): string {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return "done";
  const m = Math.ceil(ms / 60_000);
  return `${m}m left`;
}

/** Soft shared study presence — not a social network. */
export function StudyPresence({
  partnerName,
  partnerFocus,
  onChanged,
}: {
  partnerName: string;
  partnerFocus?: FocusStatus | null;
  onChanged?: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [myFocus, setMyFocus] = useState<FocusStatus | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const partnerActive = useMemo(() => {
    void tick;
    if (!partnerFocus?.endsAt) return false;
    return new Date(partnerFocus.endsAt).getTime() > Date.now();
  }, [partnerFocus, tick]);

  const mineActive = useMemo(() => {
    void tick;
    if (!myFocus?.endsAt) return false;
    return new Date(myFocus.endsAt).getTime() > Date.now();
  }, [myFocus, tick]);

  async function start(minutes: 15 | 25 | 50) {
    if (!hasApiBaseUrl()) return;
    setBusy(true);
    try {
      const res = await apiFocus({
        action: "start",
        taskId: "free",
        taskTitle: note.trim() || "Studying",
        minutes,
        note: note.trim() || null,
      });
      setMyFocus(res.focusStatus);
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    setBusy(true);
    try {
      await apiFocus({ action: "clear" });
      setMyFocus(null);
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  if (!hasApiBaseUrl()) return null;

  return (
    <section className="rounded-2xl bg-card px-5 py-4 shadow-card ring-1 ring-lavender-soft/80">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lavender">
        Study presence
      </p>
      <h2 className="mt-1 font-display text-lg text-ink">I see you working</h2>

      {partnerActive && partnerFocus ? (
        <p className="mt-2 rounded-xl bg-lavender-soft/50 px-3 py-2 text-sm text-ink">
          <span className="font-semibold text-lavender-deep">{partnerName}</span>{" "}
          is in focus
          {partnerFocus.note || partnerFocus.taskTitle
            ? ` · ${partnerFocus.note || partnerFocus.taskTitle}`
            : ""}{" "}
          · {remainingLabel(partnerFocus.endsAt)}
          <button className="tool" onClick={()=>window.dispatchEvent(new CustomEvent("frogo-start-session",{detail:{task:{id:"partner-session",title:"Study together"},n:10,partnerEnd:Date.parse(partnerFocus.endsAt)}}))}>Match end time privately</button>
        </p>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">
          {partnerName} isn’t in a focus block right now.
        </p>
      )}

      {mineActive && myFocus ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-sm text-ink">
            You’re studying
            {myFocus.note ? ` · ${myFocus.note}` : ""} ·{" "}
            {remainingLabel(myFocus.endsAt)}
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void clear()}
          >
            End
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <input
            className="w-full rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm"
            placeholder="What are you on? (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={120}
          />
          <div className="flex flex-wrap gap-2">
            {([15, 25, 50] as const).map((m) => (
              <Button
                key={m}
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void start(m)}
              >
                {m}m
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
