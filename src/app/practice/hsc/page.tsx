"use client";
import { usePracticeFlags } from "@/components/CareerPractice";
import { useDiary } from "@/lib/diary-store";
import Link from "next/link";
import { HscTracker } from "@/components/HscTracker";
export default function HscPage() {
  const { demoMode } = useDiary();
  const { flags, error } = usePracticeFlags(demoMode);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link className="tool" href="/practice">
        ← Practice
      </Link>
      <h1 className="font-display text-3xl">HSC readiness</h1>
      {demoMode || flags.hsc ? (
        <HscTracker />
      ) : (
        <p>
          {error
            ? "Could not check access. Reload to retry."
            : flags.hsc === false
              ? "HSC is turned off for your account."
              : "Checking access…"}
        </p>
      )}
    </div>
  );
}
