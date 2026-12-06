"use client";

import { useRef, useState, type ReactNode, type RefObject } from "react";
import {
  copyFrogReply,
  downloadFrogReplyPdf,
  shareFrogReply,
} from "@/lib/frog-pdf";

type Feedback = "copied" | "shared" | "pdf" | "error" | null;

function ActionChip({
  label,
  activeLabel,
  active,
  busy,
  onClick,
  icon,
}: {
  label: string;
  activeLabel?: string;
  active?: boolean;
  busy?: boolean;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition",
        "touch-manipulation active:scale-[0.97]",
        active
          ? "border-leaf/40 bg-leaf-soft text-leaf"
          : "border-lavender-soft/90 bg-lavender-soft/40 text-lavender-deep hover:bg-lavender-soft hover:shadow-card",
        busy ? "opacity-60" : "",
      ].join(" ")}
    >
      <span className="inline-flex h-3.5 w-3.5 items-center justify-center" aria-hidden>
        {icon}
      </span>
      {active && activeLabel ? activeLabel : label}
    </button>
  );
}

function IconCopy() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden>
      <rect
        x="5.5"
        y="5.5"
        width="7"
        height="7"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M3.5 10.5V3.5A1 1 0 0 1 4.5 2.5h7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconShare() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden>
      <circle cx="12" cy="3.5" r="1.6" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="4" cy="8" r="1.6" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="12" cy="12.5" r="1.6" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M5.5 7.2 10.3 4.4M5.5 8.8l4.8 2.8"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconPdf() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden>
      <path
        d="M4 2.5h5.5L13 6v7.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M9.5 2.5V6H13" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M5.5 10h5M5.5 12h3.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Interactive Copy / Share / Download PDF for assistant replies.
 * PDF captures the rendered markdown so tables look professional.
 */
export function FrogReplyActions({
  content,
  contentRef,
  showRetry,
  retryDisabled,
  onRetry,
  modelLabel,
}: {
  content: string;
  contentRef: RefObject<HTMLElement | null>;
  showRetry?: boolean;
  retryDisabled?: boolean;
  onRetry?: () => void;
  modelLabel?: string | null;
}) {
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState<"copy" | "share" | "pdf" | null>(null);
  const flashTimer = useRef<number | null>(null);

  function flash(kind: Feedback) {
    setFeedback(kind);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFeedback(null), 1600);
  }

  async function onCopy() {
    setBusy("copy");
    try {
      await copyFrogReply(content);
      flash("copied");
    } catch {
      flash("error");
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    setBusy("share");
    try {
      const result = await shareFrogReply(content);
      flash(result === "shared" ? "shared" : "copied");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        /* user cancelled share sheet */
      } else {
        flash("error");
      }
    } finally {
      setBusy(null);
    }
  }

  async function onPdf() {
    const el = contentRef.current;
    if (!el) {
      flash("error");
      return;
    }
    setBusy("pdf");
    try {
      await downloadFrogReplyPdf({ element: el, content });
      flash("pdf");
    } catch {
      flash("error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <ActionChip
          label="Copy"
          activeLabel="Copied"
          active={feedback === "copied"}
          busy={busy === "copy"}
          onClick={() => void onCopy()}
          icon={<IconCopy />}
        />
        <ActionChip
          label="Share"
          activeLabel="Shared"
          active={feedback === "shared"}
          busy={busy === "share"}
          onClick={() => void onShare()}
          icon={<IconShare />}
        />
        <ActionChip
          label={busy === "pdf" ? "Making PDF…" : "Download PDF"}
          activeLabel="Downloaded"
          active={feedback === "pdf"}
          busy={busy === "pdf"}
          onClick={() => void onPdf()}
          icon={<IconPdf />}
        />
        {showRetry && onRetry ? (
          <button
            type="button"
            disabled={retryDisabled || Boolean(busy)}
            onClick={onRetry}
            className="inline-flex items-center rounded-full border border-lavender-soft/90 bg-white px-2.5 py-1.5 text-[11px] font-bold text-lavender-deep transition hover:bg-lavender-soft/50 disabled:opacity-50"
          >
            Try again
          </button>
        ) : null}
        {modelLabel ? (
          <span className="ml-0.5 text-[10px] font-semibold text-ink-muted">
            {modelLabel}
          </span>
        ) : null}
      </div>
      {feedback === "error" ? (
        <p className="text-[10px] font-semibold text-danger" role="status">
          Couldn’t finish that — try again.
        </p>
      ) : feedback === "pdf" ? (
        <p className="text-[10px] font-semibold text-leaf" role="status">
          PDF saved — formatted like the lesson on screen.
        </p>
      ) : null}
    </div>
  );
}
