"use client";
import Link from "next/link";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
export function DraftStep({ title, label }: { title: string; label: string }) {
  const { demoMode, tomorrowDate } = useDiary();
  return (
    <Link
      className="tool"
      href="/tomorrow?day=tomorrow"
      onClick={() => {
        const owner = demoMode ? "demo" : getSessionUser()?.id;
        const key = "frogo:step:" + owner + ":" + tomorrowDate;
        sessionStorage.setItem(
          key,
          JSON.stringify([
            {
              title: title.slice(0, 200),
              tags: ["HSC"],
              isFrog: false,
              clientId: crypto.randomUUID(),
              uncertain: false,
            },
          ]),
        );
      }}
    >
      {label}
    </Link>
  );
}
