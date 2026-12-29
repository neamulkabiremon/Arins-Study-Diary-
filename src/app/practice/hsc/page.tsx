"use client";
import Link from "next/link";
import { HscTracker } from "@/components/HscTracker";
export default function HscPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link className="tool" href="/practice">
        ← Practice
      </Link>
      <h1 className="font-display text-3xl">HSC readiness</h1>
      <HscTracker />
    </div>
  );
}
