"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  apiCreateFrogMemory,
  apiDeleteFrogMemory,
  apiListFrogMemories,
  hasApiBaseUrl,
} from "@/lib/api";

/** Durable facts Frog injects into every chat (exam path, weak subjects…). */
export function FrogMemoryPanel() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [kind, setKind] = useState("note");
  const [rows, setRows] = useState<
    Array<{ id: string; kind: string; text: string; pinned: boolean }>
  >([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!hasApiBaseUrl()) return;
    const res = await apiListFrogMemories();
    setRows(res.memories);
  }

  useEffect(() => {
    if (open) void load().catch(() => undefined);
  }, [open]);

  async function add() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await apiCreateFrogMemory({ kind, text: text.trim() });
      setText("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await apiDeleteFrogMemory(id);
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!hasApiBaseUrl()) return null;

  return (
    <div className="rounded-xl border border-lavender-soft/80 bg-card/80 px-3 py-2">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-lavender-deep"
        onClick={() => setOpen((v) => !v)}
      >
        Frog memory
        <span className="text-xs font-bold text-ink-muted">
          {open ? "Hide" : "Edit"}
        </span>
      </button>
      {open ? (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-ink-muted">
            Facts Frog always knows — exam path, weak subjects, prefs.
          </p>
          <div className="flex gap-2">
            <select
              className="rounded-lg border border-lavender-soft bg-ivory px-2 py-1.5 text-xs"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="exam">exam</option>
              <option value="weak">weak</option>
              <option value="habit">habit</option>
              <option value="pref">pref</option>
              <option value="note">note</option>
            </select>
            <input
              className="min-w-0 flex-1 rounded-lg border border-lavender-soft bg-ivory px-2 py-1.5 text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="HSC ICT is weakest…"
              maxLength={500}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !text.trim()}
              onClick={() => void add()}
            >
              Add
            </Button>
          </div>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-lavender-soft/30 px-2 py-1.5 text-xs"
              >
                <span>
                  <span className="font-bold text-lavender">[{r.kind}]</span>{" "}
                  {r.text}
                </span>
                <button
                  type="button"
                  className="shrink-0 font-bold text-ink-muted"
                  disabled={busy}
                  onClick={() => void remove(r.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
