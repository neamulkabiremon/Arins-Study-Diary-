"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { apiHumanize, hasApiBaseUrl } from "@/lib/api";
import { isDemoMode } from "@/lib/mode";

const TONES = [
  { id: "natural", label: "Natural" },
  { id: "casual", label: "Casual" },
  { id: "professional", label: "Professional" },
  { id: "warm", label: "Warm" },
  { id: "concise", label: "Concise" },
] as const;

type Tone = (typeof TONES)[number]["id"];

export function HumanizeView() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [notes, setNotes] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>("natural");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function run() {
    setError(null);
    setNotes(null);
    if (!input.trim()) {
      setError("Paste some text first.");
      return;
    }
    if (isDemoMode() || !hasApiBaseUrl()) {
      setError("Sign in (live mode) to use the humanizer.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiHumanize({ text: input, tone });
      setOutput(res.humanized);
      setNotes(res.notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Humanize failed");
    } finally {
      setBusy(false);
    }
  }

  async function copyOut() {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lavender">
          Writing tool
        </p>
        <h1 className="font-display text-3xl text-ink">AI text humanizer</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
          Paste stiff or AI-sounding text. Get a rewrite that keeps your meaning
          but sounds natural, varied, and conversational — like a person wrote
          it.
        </p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {TONES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTone(t.id)}
            className={[
              "rounded-full px-3 py-1.5 text-xs font-bold transition",
              tone === t.id
                ? "bg-lavender text-white"
                : "bg-lavender-soft/70 text-lavender-deep hover:bg-lavender-soft",
            ].join(" ")}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section className="grid gap-4 lg:grid-cols-2">
        <label className="block space-y-2">
          <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
            Original
          </span>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={14}
            placeholder="Paste AI-generated or stiff writing here…"
            className="w-full rounded-2xl border border-lavender-soft bg-card px-4 py-3 text-sm leading-relaxed text-ink shadow-card outline-none ring-lavender/30 focus:ring-2"
          />
          <p className="text-[11px] text-ink-muted">
            {input.trim().length.toLocaleString()} characters
          </p>
        </label>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
              Humanized
            </span>
            <button
              type="button"
              disabled={!output}
              onClick={() => void copyOut()}
              className="rounded-full bg-lavender-soft px-3 py-1 text-[11px] font-bold text-lavender-deep disabled:opacity-40"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <textarea
            value={output}
            readOnly
            rows={14}
            placeholder="Your rewrite will appear here…"
            className="w-full rounded-2xl border border-lavender-soft bg-ivory px-4 py-3 text-sm leading-relaxed text-ink shadow-card outline-none"
          />
          {notes ? (
            <p className="text-[11px] leading-relaxed text-lavender-deep">
              {notes}
            </p>
          ) : null}
        </div>
      </section>

      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void run()}>
          {busy ? "Humanizing…" : "Humanize text"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || (!input && !output)}
          onClick={() => {
            setInput("");
            setOutput("");
            setNotes(null);
            setError(null);
          }}
        >
          Clear
        </Button>
        {output ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setInput(output);
              setOutput("");
              setNotes(null);
            }}
          >
            Use result as input
          </Button>
        ) : null}
      </div>
    </div>
  );
}
