"use client";

import { useEffect, useState } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { apiGetPhoto, apiPhotoGallery, hasApiBaseUrl } from "@/lib/api";
import { formatDhakaLong } from "@/lib/dates";

export function MemoriesGallery({
  who,
}: {
  who?: "partner";
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [items, setItems] = useState<
    Array<{ planDate: string; photoFileId: string; taskCount: number }>
  >([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const lightboxRef = useFocusTrap(Boolean(active), () => setActive(null));

  useEffect(() => {
    if (!hasApiBaseUrl()) {
      setLoading(false);
      setError("Sign in to see notebook memories.");
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiPhotoGallery(month, who)
      .then(async (res) => {
        if (cancelled) return;
        setItems(res.items);
        setMonth(res.month);
        const next: Record<string, string> = {};
        await Promise.all(
          res.items.slice(0, 24).map(async (it) => {
            try {
              const photo = await apiGetPhoto(it.photoFileId);
              next[it.photoFileId] = photo.displayUrl;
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
  }, [month, who]);

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  }

  const open = items.find((i) => i.photoFileId === active);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg text-ink">Notebook memories</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-bold text-lavender-deep"
            onClick={() => shiftMonth(-1)}
          >
            Prev
          </button>
          <span className="text-xs font-semibold text-ink-muted">{month}</span>
          <button
            type="button"
            className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-bold text-lavender-deep"
            onClick={() => shiftMonth(1)}
          >
            Next
          </button>
        </div>
      </div>
      {loading ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {!loading && items.length === 0 ? (
        <p className="rounded-2xl bg-lavender-soft/40 px-4 py-6 text-center text-sm text-ink-muted">
          No notebook photos this month yet.
        </p>
      ) : (
        <ul className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((it) => (
            <li key={it.photoFileId} className="min-w-0">
              <button
                type="button"
                onClick={() => setActive(it.photoFileId)}
                className="w-full max-w-full overflow-hidden rounded-2xl bg-card text-left shadow-card ring-1 ring-lavender-soft"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbs[it.photoFileId] || undefined}
                  alt=""
                  className="aspect-[3/4] h-auto w-full max-w-full bg-ivory-deep object-cover"
                />
                <div className="px-2.5 py-2">
                  <p className="text-xs font-semibold text-ink">
                    {formatDhakaLong(it.planDate)}
                  </p>
                  <p className="text-[10px] text-ink-muted">
                    {it.taskCount} tasks
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && thumbs[open.photoFileId] ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/50 p-4"
          role="presentation"
          onClick={() => setActive(null)}
        >
          <div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Notebook ${open.planDate}`}
            className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-card p-3 shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbs[open.photoFileId]}
              alt={`Notebook ${open.planDate}`}
              className="w-full rounded-xl"
            />
            <p className="mt-2 text-sm font-semibold text-ink">
              {formatDhakaLong(open.planDate)} · {open.taskCount} tasks
            </p>
            <button
              type="button"
              className="mt-2 text-sm font-bold text-lavender"
              onClick={() => setActive(null)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
