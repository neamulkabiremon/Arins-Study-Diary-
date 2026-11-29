"use client";

import { useFocusTrap } from "@/hooks/useFocusTrap";
import { Button } from "./Button";

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const trapRef = useFocusTrap(open, busy ? undefined : onCancel);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
      role="presentation"
      onClick={busy ? undefined : onCancel}
    >
      <div
        ref={trapRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-body"
        className="animate-menu-pop w-full max-w-sm overflow-hidden rounded-[1.35rem] border border-lavender-soft bg-card shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-5">
          <h2
            id="confirm-dialog-title"
            className="font-display text-xl text-ink"
          >
            {title}
          </h2>
          <p id="confirm-dialog-body" className="mt-2 text-sm text-ink-muted">
            {body}
          </p>
        </div>
        <div className="flex gap-2 border-t border-lavender-soft px-5 py-3">
          <Button
            variant="ghost"
            className="flex-1"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            className={[
              "flex-1",
              danger ? "!bg-danger hover:!bg-danger/90" : "",
            ].join(" ")}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
