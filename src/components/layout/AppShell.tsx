"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LeafCorner } from "@/components/illustrations/Lavender";
import { AccountMenu } from "./AccountMenu";
import { MobileNav } from "./MobileNav";
import { NavProgress } from "./NavProgress";
import { OfflineBanner } from "./OfflineBanner";
import { PageTransition } from "./PageTransition";
import { PullToRefresh } from "./PullToRefresh";
import { Sidebar } from "./Sidebar";

export function AppShell({
  children,
  demoBanner,
}: {
  children: ReactNode;
  demoBanner?: string | null;
}) {
  const pathname = usePathname();
  const isLogin = pathname === "/login";

  if (isLogin) {
    return (
      <div className="relative min-h-dvh max-w-full overflow-x-clip">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <NavProgress />
        <OfflineBanner />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,_rgba(139,107,181,0.16),_transparent_60%)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute right-0 top-0 z-0 opacity-90"
          aria-hidden
        >
          <LeafCorner className="h-32 w-32 sm:h-40 sm:w-40" />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-7 sm:py-10"
        >
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh max-w-full overflow-x-clip lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <NavProgress />
      <div
        className="pointer-events-none absolute right-0 top-0 z-0 opacity-80"
        aria-hidden
      >
        <LeafCorner className="h-28 w-28 sm:h-36 sm:w-36" />
      </div>
      <Sidebar />
      <div className="relative z-10 flex min-w-0 max-w-full flex-1 flex-col">
        <OfflineBanner />
        {demoBanner ? (
          <div
            role="status"
            className="border-b border-lavender-mid/30 bg-gold-soft/80 px-4 py-2 text-center text-xs font-medium text-ink"
          >
            {demoBanner}
          </div>
        ) : null}
        <header className="sticky top-0 z-40 border-b border-lavender-soft/40 bg-ivory/85 px-4 py-2.5 backdrop-blur-md sm:px-7">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 lg:invisible">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/frogoday-icon.jpg"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-xl object-cover ring-1 ring-lavender-mid/30"
              />
              <p className="font-display text-base text-lavender-deep lg:text-lg">
                Frogoday
              </p>
            </div>
            <AccountMenu />
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-7 sm:pt-7 lg:pb-12"
        >
          <PullToRefresh>
            <PageTransition>{children}</PageTransition>
          </PullToRefresh>
        </main>
        <MobileNav />
      </div>
    </div>
  );
}
