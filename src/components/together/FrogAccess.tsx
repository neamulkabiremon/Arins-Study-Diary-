"use client";
import { useState } from "react";
import {
  apiChangeFrogAccess,
  type FrogPermission,
  type FrogAction,
} from "@/lib/api";
import { Button } from "@/components/ui/Button";

export function FrogAccess({
  name,
  partner,
  access,
  reload,
}: {
  name: string;
  partner: string;
  access: { mine: FrogPermission; theirs: FrogPermission };
  reload: () => Promise<void>;
}) {
  const { mine, theirs } = access;
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function change(action: FrogAction) {
    setBusy(true);
    setError("");
    try {
      const target =
        action === "request" || action === "cancel" ? theirs : mine;
      await apiChangeFrogAccess(action, partner, target.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      await reload();
      setBusy(false);
    }
  }
  return (
    <details
      key={mine.state + theirs.state}
      open={mine.state === "pending" || theirs.state !== "shared"}
      className="border-y border-lavender-soft text-sm text-ink-muted space-y-2 [&_button]:text-xs [&_button]:py-2 [&_button]:px-3"
    >
      <summary className="cursor-pointer py-3 font-semibold text-lavender-deep">
        {mine.state === "pending"
          ? name + " requested access · Review"
          : theirs.state === "pending"
            ? "Sharing · Request pending"
            : "Frog list sharing"}
      </summary>
      {mine.state === "pending" && (
        <div className="space-y-3 rounded-2xl bg-lavender-soft p-4">
          <strong>{name} wants to see your Frog list</strong>
          <p className="text-sm">
            Share today’s confirmed task titles, main Frog and completion status
            each day until you stop. Read-only. Drafts and study records stay
            private.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => change("approve")}>
              Approve
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => change("decline")}
            >
              Decline
            </Button>
          </div>
        </div>
      )}
      {mine.state === "shared" && (
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <p className="text-sm">
            {name} can see your daily list
            {mine.id === "preferences" ? " and focus activity" : ""}.
          </p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => change("stop")}
          >
            Stop sharing{mine.id === "preferences" ? " list & focus" : ""}
          </Button>
        </div>
      )}
      {mine.state === "private" && (
        <p className="text-sm text-ink-muted">
          Your list is private. Requesting access keeps it private.
        </p>
      )}
      {theirs.state === "pending" ? (
        <div className="flex items-center flex-wrap justify-between gap-2">
          <span>Waiting for {name}’s approval</span>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => change("cancel")}
          >
            Cancel request
          </Button>
        </div>
      ) : theirs.state === "shared" ? (
        <p className="text-sm text-leaf">
          {name} shares their daily list with you.
        </p>
      ) : (
        <Button fullWidth disabled={busy} onClick={() => change("request")}>
          Ask {name} to share their Frog list
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </details>
  );
}
