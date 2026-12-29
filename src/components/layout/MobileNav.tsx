"use client";
import {useStudyLanguage} from "@/lib/study-language";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  getSessionUser,
  SESSION_UPDATED_EVENT,
  type SessionUser,
} from "@/lib/session";
import { filterNavItems, NAV_ITEMS } from "./nav";
import { NavIconSvg } from "./NavIcons";

export function MobileNav() {
  const {t:tr}=useStudyLanguage();
  const pathname = usePathname();
  const [pin,setPin]=useState("/together");
  const [session, setSessionState] = useState<SessionUser | null>(null);

  useEffect(() => {
    const sync=()=>{const user=getSessionUser();setSessionState(user);setPin(localStorage.getItem("frogo-pin-"+user?.id)||(user?.partnerId||user?.partner||user?.role!=="member"?"/together":"/exam"))};
    sync();
    window.addEventListener(SESSION_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SESSION_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const primary = filterNavItems(NAV_ITEMS, {
    role: session?.role,
    flags: session?.features,
    hideMoreOnly: true,
  });

  const custom=filterNavItems(NAV_ITEMS,{role:session?.role,flags:session?.features}).find(i=>i.href===pin);
  const items=primary.map(item=>item.href==="/together"&&custom?custom:item);
  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-lavender-soft/90 bg-ivory/95 shadow-[0_-8px_30px_rgba(92,61,130,0.06)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)] sm:px-2">
        {items.filter(item=>!["/date","/plugins","/humanize","/money","/rewards"].includes(item.href)||pathname===item.href).map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                className={[
                  "flex flex-col items-center gap-1 px-1 py-3 text-xs font-semibold transition-all duration-200 active:scale-95 sm:px-2 sm:text-[11px]",
                  active ? "text-lavender" : "text-ink-muted",
                ].join(" ")}
                aria-current={active ? "page" : undefined}
              >
                <span
                  className={[
                    "flex h-9 w-9 items-center justify-center rounded-2xl transition-all duration-200",
                    active
                      ? "scale-105 bg-lavender-soft text-lavender-deep"
                      : "",
                  ].join(" ")}
                >
                  <NavIconSvg name={item.icon} className="h-5 w-5" />
                </span>
                {tr(item.short)}
              </Link>
            </li>
          );
        })}
        <li className="flex-1"><Link href="/more" className="flex flex-col items-center gap-1 py-3 text-xs font-semibold" aria-current={pathname==="/more"?"page":undefined}><span className="grid h-9 w-9 place-items-center text-lg" aria-hidden>•••</span>{tr("More")}</Link></li>
      </ul>
    </nav>
  );
}
