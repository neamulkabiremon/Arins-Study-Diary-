"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";
type Track = "interview" | "awsExam";
export const titles = {
  interview: "France interviews",
  awsExam: "AWS GenAI Developer Pro",
};
export async function request(track?: Track, attempt?: unknown, offset = 0) {
  const res = await fetch(
    resolveApiBase() +
      "/practice-tracks" +
      (track ? "?v=2&track=" + track + "&offset=" + offset : ""),
    {
      cache: "no-store",
      method: attempt ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + getToken(),
        ...(attempt ? { "Content-Type": "application/json" } : {}),
      },
      body: attempt ? JSON.stringify(attempt) : undefined,
    },
  );
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "This track is turned off for your account."
        : "Couldn’t connect. Check your connection and try again.",
    );
  return res.json();
}
export function usePracticeFlags(demo = false) {
  const [flags, set] = useState<
    Partial<Record<Track | "hsc" | "french", boolean>>
  >({});
  const [error, fail] = useState(false);
  useEffect(() => {
    if (demo) return;
    let version = 0;
    const load = () => {
      const id = ++version;
      return request()
        .then((v) => {
          if (id !== version) return;
          set(v);
          fail(false);
        })
        .catch(() => {
          if (id === version) fail(true);
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      ++version;
      window.removeEventListener("focus", load);
    };
  }, [demo]);
  return { flags, error };
}
export function CareerLinks({
  flags,
  error,
}: ReturnType<typeof usePracticeFlags>) {
  if (error)
    return (
      <p>
        Career practice unavailable.{" "}
        <button className="underline" onClick={() => location.reload()}>
          Retry
        </button>
      </p>
    );
  if (!flags.interview && !flags.awsExam && !flags.french) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {flags.french && (
        <Link
          href="/practice/french"
          className="rounded-2xl bg-blue-50 p-5 text-blue-950 sm:col-span-2"
        >
          <span className="text-xs uppercase tracking-widest">
            A1 target · 120 days + 60 towards A2
          </span>
          <strong className="block text-xl my-2">French language →</strong>Read,
          listen, speak and write every day
        </Link>
      )}
      {(["interview", "awsExam"] as const).map(
        (t) =>
          flags[t] && (
            <Link
              key={t}
              href={"/practice/" + t}
              className={
                "rounded-2xl p-5 space-y-2 transition hover:shadow-soft " +
                (t === "interview"
                  ? "bg-lavender-soft text-lavender-deep"
                  : "bg-slate-800 text-white")
              }
            >
              <span className="text-xs uppercase tracking-widest">
                {t === "interview"
                  ? "15 min daily · 200 questions with tips"
                  : "AIP-C01 · 75 drills + 75 mock"}
              </span>
              <strong className="block text-xl">{titles[t]} →</strong>
              <span className="block text-sm">
                {t === "interview"
                  ? "Campus France, university & visa"
                  : "Theory, drills & a timed mock"}
              </span>
            </Link>
          ),
      )}
    </div>
  );
}
