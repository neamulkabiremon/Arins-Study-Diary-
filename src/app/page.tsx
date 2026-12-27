"use client";
import { useState } from "react";
import Link from "next/link";
import { FrogodayMark } from "@/components/brand/FrogodayMark";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { isDemoMode } from "@/lib/mode";
export default function Home() {
  const [frog, setFrog] = useState(0);
  const tasks = [
    "Practice five physics problems",
    "Review chemistry flashcards",
    "Read one English passage",
  ];
  return (
    <div className="relative">
      <header className="flex items-center justify-between">
        <FrogodayMark size="md" href="/" />
        <Link className="tool" href="/login">
          Sign in →
        </Link>
      </header>
      <div className="grid items-center gap-10 py-12 lg:min-h-[75vh] lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <section className="space-y-6">
          <p className="text-sm font-bold uppercase tracking-[.16em] text-leaf">
            Your daily study planner
          </p>
          <h1 className="font-display text-5xl leading-[1.12] tracking-tight text-ink sm:text-6xl">
            Plan tonight.
            <br />
            <span className="text-lavender-deep">
              Find your focus tomorrow.
            </span>
          </h1>
          <p className="max-w-md text-lg leading-relaxed text-ink-muted">
            Turn a notebook photo or a few lines of text into a checklist.
            Choose your Frog, the one task that matters most, and start with two
            minutes.
          </p>
          <Link
            className="inline-flex rounded-2xl bg-lavender px-6 py-4 font-semibold text-white"
            href={isDemoMode() ? "/today" : "/signup"}
          >
            {isDemoMode() ? "Open demo" : "Create my first plan"} →
          </Link>
          <p className="text-sm text-ink-muted">
            Start solo. Invite a study partner whenever you’re ready.
          </p>
        </section>
        <section className="relative rounded-[2rem] border border-lavender-mid/50 bg-card p-5 shadow-soft sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Try a sample day</h2>
            <PipMascotGif size="md" mood="wave" media="video" />
          </div>
          <p className="mb-5 text-ink-muted">Tap a task to choose your Frog.</p>
          {tasks.map((t, i) => (
            <button
              className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-lavender-soft p-4 text-left aria-pressed:border-lavender aria-pressed:bg-lavender-soft"
              key={t}
              aria-pressed={frog === i}
              onClick={() => setFrog(i)}
            >
              <span aria-hidden>{frog === i ? "🐸" : "○"}</span>
              {t}
            </button>
          ))}
          <p
            className="mt-4 text-sm font-semibold text-leaf"
            aria-live="polite"
          >
            Start with {["one equation", "three cards", "one paragraph"][frog]}.
          </p>
        </section>
      </div>
      <Link href="/privacy" className="text-sm underline">
        Privacy and data use
      </Link>
    </div>
  );
}
