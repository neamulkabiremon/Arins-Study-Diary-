"use client";

import { useRef, useState, type ReactNode, type RefObject } from "react";
import {
  copyFrogReply,
  downloadFrogReplyPdf,
  shareFrogReply,
} from "@/lib/frog-pdf";

type Feedback = "copied" | "shared" | "pdf" | "error" | null;

/** ChatGPT-style icon button — large tap target, icon-first. */
function IconBtn({
  label,
  active,
  busy,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  busy?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onClick}
      className={[
        "inline-flex h-10 w-10 items-center justify-center rounded-xl",
        "text-ink-muted transition touch-manipulation",
        "hover:bg-lavender-soft/70 hover:text-lavender-deep",
        "active:scale-95 disabled:opacity-50",
        active ? "bg-leaf-soft text-leaf" : "",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function IconCopy({ done }: { done?: boolean }) {
  if (done) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
        <path
          d="M5 13l4 4L19 7"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <rect
        x="9"
        y="9"
        width="11"
        height="11"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M6 15V6.8A1.8 1.8 0 0 1 7.8 5H16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconShare() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path
        d="M12 4v11"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M8.5 7.5 12 4l3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 13v4.2A1.8 1.8 0 0 0 7.8 19h8.4a1.8 1.8 0 0 0 1.8-1.8V13"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconPdf({ busy }: { busy?: boolean }) {
  if (busy) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 animate-spin" aria-hidden>
        <circle
          cx="12"
          cy="12"
          r="8"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeDasharray="36 20"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path
        d="M7 3.5h6.5L18 8v11.5A1.5 1.5 0 0 1 16.5 21h-9A1.5 1.5 0 0 1 6 19.5v-14A1.5 1.5 0 0 1 7.5 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M13.5 3.5V8H18" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M9 13h6M9 16.5h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconRetry() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <path
        d="M4.5 12a7.5 7.5 0 0 1 12.7-5.4L19 9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 4.5V9H15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 12a7.5 7.5 0 0 1-12.7 5.4L5 15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * ChatGPT-like reply toolbar: Copy / Share / Download PDF.
 * PDF rebuilds the lesson with hex-safe styles so tables export cleanly.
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
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const flashTimer = useRef<number | null>(null);

  function flash(kind: Feedback) {
    setFeedback(kind);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => {
      setFeedback(null);
      setErrorDetail(null);
    }, 2200);
  }

  async function onCopy() {
    setBusy("copy");
    setErrorDetail(null);
    try {
      await copyFrogReply(content);
      flash("copied");
    } catch {
      flash("error");
      setErrorDetail("Copy blocked by the browser.");
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    setBusy("share");
    setErrorDetail(null);
    try {
      const result = await shareFrogReply(content);
      flash(result === "shared" ? "shared" : "copied");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        /* cancelled */
      } else {
        flash("error");
        setErrorDetail("Share failed.");
      }
    } finally {
      setBusy(null);
    }
  }

  async function onPdf() {
    setBusy("pdf");
    setErrorDetail(null);
    try {
      await downloadFrogReplyPdf({
        element: contentRef.current,
        content,
      });
      flash("pdf");
    } catch (err) {
      console.error("[frog-pdf]", err);
      flash("error");
      setErrorDetail(
        err instanceof Error ? err.message : "PDF export failed",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 space-y-1">
      <div className="flex flex-wrap items-center gap-0.5">
        <IconBtn
          label={feedback === "copied" ? "Copied" : "Copy"}
          active={feedback === "copied"}
          busy={busy === "copy"}
          onClick={() => void onCopy()}
        >
          <IconCopy done={feedback === "copied"} />
        </IconBtn>
        <IconBtn
          label={feedback === "shared" ? "Shared" : "Share"}
          active={feedback === "shared"}
          busy={busy === "share"}
          onClick={() => void onShare()}
        >
          <IconShare />
        </IconBtn>
        <IconBtn
          label={busy === "pdf" ? "Making PDF…" : "Download PDF"}
          active={feedback === "pdf"}
          busy={busy === "pdf"}
          onClick={() => void onPdf()}
        >
          <IconPdf busy={busy === "pdf"} />
        </IconBtn>
        {showRetry && onRetry ? (
          <IconBtn
            label="Try again"
            busy={retryDisabled || Boolean(busy)}
            onClick={onRetry}
          >
            <IconRetry />
          </IconBtn>
        ) : null}
        {modelLabel ? (
          <span className="ml-2 text-[10px] font-semibold text-ink-muted">
            {modelLabel}
          </span>
        ) : null}
      </div>
      {feedback === "error" ? (
        <p className="text-[11px] font-semibold text-danger" role="status">
          {errorDetail || "Couldn’t finish that — try again."}
        </p>
      ) : feedback === "pdf" ? (
        <p className="text-[11px] font-semibold text-leaf" role="status">
          PDF downloaded.
        </p>
      ) : feedback === "copied" ? (
        <p className="text-[11px] font-semibold text-leaf" role="status">
          Copied to clipboard.
        </p>
      ) : null}
    </div>
  );
}
