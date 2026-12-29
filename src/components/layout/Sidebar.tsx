"use client";
import {useStudyLanguage} from "@/lib/study-language";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FrogodayMark } from "@/components/brand/FrogodayMark";
import { BooksTea } from "@/components/illustrations/BooksTea";
import {
  getSessionUser,
  SESSION_UPDATED_EVENT,
  type SessionUser,
} from "@/lib/session";
import { filterNavItems, NAV_ITEMS } from "./nav";
import { NavIconSvg } from "./NavIcons";

export function Sidebar() {
  const {t:tr}=useStudyLanguage();
  const pathname = usePathname();
  const [session, setSessionState] = useState<SessionUser | null>(null);

  useEffect(() => {
    const sync = () => setSessionState(getSessionUser());
    sync();
    window.addEventListener(SESSION_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SESSION_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const items = filterNavItems(NAV_ITEMS, {
    role: session?.role,
    flags: session?.features,
  });

  return (
    <aside className="relative hidden w-[14rem] shrink-0 flex-col border-r border-lavender-soft/70 bg-sidebar/95 px-4 py-7 backdrop-blur-sm lg:flex">
      <div className="mb-10 px-2">
        <FrogodayMark size="md" href="/today" />
      </div>

      <nav aria-label="Main" className="flex flex-1 flex-col gap-1.5">
        {items.filter(item=>!["/date","/plugins","/humanize","/money","/rewards"].includes(item.href)||pathname===item.href).map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={[
                "flex items-center gap-3 rounded-full px-4 py-3 text-sm font-semibold transition-all duration-200 active:scale-[0.98]",
                active
                  ? "bg-lavender text-white shadow-soft"
                  : "text-ink-muted hover:bg-white/70 hover:text-ink",
              ].join(" ")}
              aria-current={active ? "page" : undefined}
            >
              <NavIconSvg name={item.icon} />
              {tr(item.label)}
            </Link>
          );
        })}
        <Link href="/more" className="tool">{tr("More")} · {tr("Preferences")}</Link>
      </nav>

      <div className="mt-auto px-1 pt-8 opacity-95">
        <BooksTea className="h-28 w-full" />
      </div>
    </aside>
  );
}
