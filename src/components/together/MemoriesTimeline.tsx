"use client";

import { useEffect, useState } from "react";
import {
  apiGetPhoto,
  apiTogetherTimeline,
  hasApiBaseUrl,
} from "@/lib/api";

export function MemoriesTimeline() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [items, setItems] = useState<
    Awaited<ReturnType<typeof apiTogetherTimeline>>["items"]
  >([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasApiBaseUrl()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiTogetherTimeline(month)
      .then(async (res) => {
        if (cancelled) return;
        setItems(res.items);
        setMonth(res.month);
        const next: Record<string, string> = {};
        await Promise.all(
          res.items
            .filter((i) => i.kind === "photo" && i.photoFileId)
            .slice(0, 12)
            .map(async (it) => {
              try {
                const photo = await apiGetPhoto(it.photoFileId!);
                next[it.photoFileId!] = photo.displayUrl;
              } catch {
                /* skip */
              }
            }),
        );
        if (!cancelled) setThumbs((t) => ({ ...t, ...next }));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [month]);

  function shift(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  }

  if (!hasApiBaseUrl()) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg text-ink">Our timeline</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-bold text-lavender-deep"
            onClick={() => shift(-1)}
          >
            Prev
          </button>
          <span className="text-xs font-semibold text-ink-muted">{month}</span>
          <button
            type="button"
            className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-bold text-lavender-deep"
            onClick={() => shift(1)}
          >
            Next
          </button>
        </div>
      </div>
      {loading ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <ol className="space-y-3">
        {items.map((it, idx) => (
          <li
            key={`${it.kind}-${it.at}-${idx}`}
            className="flex gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-lavender-soft/70"
          >
            <div className="mt-0.5 w-16 shrink-0 text-[10px] font-bold uppercase tracking-wide text-lavender">
              {it.kind}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{it.title}</p>
              {it.body ? (
                <p className="mt-0.5 line-clamp-3 text-sm text-ink-muted">
                  {it.body}
                </p>
              ) : null}
              {it.photoFileId && thumbs[it.photoFileId] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumbs[it.photoFileId]}
                  alt=""
                  className="mt-2 h-28 w-full rounded-xl object-cover"
                />
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {!loading && !items.length ? (
        <p className="text-sm text-ink-muted">No moments this month yet.</p>
      ) : null}
    </section>
  );
}
