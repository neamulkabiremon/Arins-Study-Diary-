"use client";

import Link from "next/link";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import type { StudyTask } from "@/lib/types";

export function DayCompleteModal({
  open,
  title,
  body,
  tomorrowTasks,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  tomorrowTasks?: StudyTask[] | null;
  onClose: () => void;
}) {
  const trapRef = useFocusTrap(open, onClose);

  if (!open) return null;

  const preview = (tomorrowTasks ?? []).slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-complete-title"
        className="animate-menu-pop w-full max-w-md overflow-hidden rounded-[1.5rem] border border-lavender-soft bg-card shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 bg-gradient-to-r from-lavender via-blush to-gold" />
        <div className="px-6 py-7 text-center sm:px-8">
          <PipMascotGif
            size="lg"
            mood="cheer"
            media="video"
            className="mx-auto !h-24 !w-24"
          />
          <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-lavender">
            Full plan complete
          </p>
          <h2
            id="day-complete-title"
            className="mt-3 font-display text-2xl leading-snug text-lavender-deep sm:text-3xl"
          >
            {title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {body}
          </p>

          <div className="mt-5 rounded-2xl bg-lavender-soft/40 px-4 py-3 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
              Tonight&apos;s wind-down
            </p>
            {preview.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {preview.map((t) => (
                  <li key={t.id} className="text-sm text-ink">
                    {t.title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                No plan locked for tomorrow yet — set Frog while it&apos;s fresh.
              </p>
            )}
            <Link
              href="/tomorrow"
              className="mt-3 inline-block text-sm font-bold text-lavender"
              onClick={onClose}
            >
              {preview.length > 0 ? "Review tomorrow →" : "Plan tomorrow →"}
            </Link>
          </div>

          <Button className="mt-6 w-full sm:w-auto" onClick={onClose}>
            Thank you — continue
          </Button>
        </div>
      </div>
    </div>
  );
}
