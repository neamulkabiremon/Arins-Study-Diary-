"use client";

import { useEffect, useState } from "react";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import {
  apiGetEveningClose,
  apiPostEveningClose,
  hasApiBaseUrl,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";

/** Soft evening wind-down — finishes, slips, one line, seed tomorrow. */
export function EveningCloseRitual() {
  const { todayDate, refreshLive } = useDiary();
  const [open, setOpen] = useState(false);
  const [finished, setFinished] = useState("");
  const [slipped, setSlipped] = useState("");
  const [line, setLine] = useState("");
  const [seedTomorrow, setSeedTomorrow] = useState(true);
  const [sendToPartner, setSendToPartner] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasApiBaseUrl()) return;
    void apiGetEveningClose(todayDate)
      .then((r) => {
        if (!r.close) return;
        setFinished(r.close.finished || "");
        setSlipped(r.close.slipped || "");
        setLine(r.close.lineToPartner || "");
        setSaved(true);
      })
      .catch(() => undefined);
  }, [todayDate]);

  // Suggest open after 8:30pm Dhaka if not saved yet
  useEffect(() => {
    if (saved) return;
    const tick = () => {
      const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Dhaka",
          hour: "numeric",
          hour12: false,
        }).format(new Date()),
      );
      if (hour >= 20) setOpen(true);
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [saved]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await apiPostEveningClose({
        finished,
        slipped,
        lineToPartner: line,
        seedTomorrow,
        sendToPartner: sendToPartner && Boolean(line.trim()),
      });
      setSaved(true);
      setOpen(false);
      await refreshLive();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  if (!hasApiBaseUrl()) return null;

  return (
    <section className="rounded-2xl bg-card px-4 py-4 shadow-card ring-1 ring-lavender-soft/80 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <PipMascotGif size="sm" mood="sleep" className="mt-0.5 shrink-0" />
          <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lavender">
            Evening close
          </p>
          <h2 className="mt-1 font-display text-lg text-ink">
            {saved ? "Closed for tonight" : "Five soft minutes"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            What finished, what slipped, one line to your person — then seed
            tomorrow.
          </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="shrink-0"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Hide" : saved ? "Edit" : "Close day"}
        </Button>
      </div>

      {open ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="font-semibold text-ink">Finished</span>
            <textarea
              className="mt-1 w-full rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink"
              rows={2}
              value={finished}
              onChange={(e) => setFinished(e.target.value)}
              placeholder="ICT done, gym done…"
            />
          </label>
          <label className="block text-sm">
            <span className="font-semibold text-ink">Slipped</span>
            <textarea
              className="mt-1 w-full rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink"
              rows={2}
              value={slipped}
              onChange={(e) => setSlipped(e.target.value)}
              placeholder="Language practice — carry to tomorrow"
            />
          </label>
          <label className="block text-sm">
            <span className="font-semibold text-ink">One line to partner</span>
            <textarea
              className="mt-1 w-full rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink"
              rows={2}
              value={line}
              onChange={(e) => setLine(e.target.value)}
              placeholder="Miss you — calling after Frog"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={seedTomorrow}
              onChange={(e) => setSeedTomorrow(e.target.checked)}
            />
            Carry incomplete tasks onto tomorrow (draft only)
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={sendToPartner}
              onChange={(e) => setSendToPartner(e.target.checked)}
              disabled={!line.trim()}
            />
            Also send the line as a Notes message
          </label>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="button" disabled={busy} onClick={() => void submit()}>
            {busy ? "Saving…" : "Save evening close"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
