"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";
import { useDiary } from "@/lib/diary-store";

const PULL_THRESHOLD = 72;
const MAX_PULL = 120;

function scrollTop(): number {
  return (
    window.scrollY ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0
  );
}

/** Swipe down from top of page → refresh diary (mobile-friendly). */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const { refreshLive, demoMode } = useDiary();
  const startY = useRef(0);
  const pulling = useRef(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const armed = !demoMode;

  const runRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setPull(PULL_THRESHOLD * 0.7);
    try {
      await refreshLive();
    } finally {
      setRefreshing(false);
      setPull(0);
    }
  }, [refreshLive, refreshing]);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (!armed || refreshing) return;
      if (scrollTop() > 2) {
        pulling.current = false;
        return;
      }
      startY.current = e.touches[0]?.clientY ?? 0;
      pulling.current = true;
    },
    [armed, refreshing],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      if (!armed || !pulling.current || refreshing) return;
      if (scrollTop() > 2) {
        pulling.current = false;
        setPull(0);
        return;
      }
      const y = e.touches[0]?.clientY ?? 0;
      const dy = y - startY.current;
      if (dy <= 0) {
        setPull(0);
        return;
      }
      // Resistive pull curve
      const next = Math.min(MAX_PULL, dy * 0.55);
      setPull(next);
    },
    [armed, refreshing],
  );

  const onTouchEnd = useCallback(() => {
    if (!armed || !pulling.current) {
      setPull(0);
      return;
    }
    pulling.current = false;
    if (pull >= PULL_THRESHOLD) {
      void runRefresh();
    } else {
      setPull(0);
    }
  }, [armed, pull, runRefresh]);

  // Reset if user scrolls away mid-gesture
  useEffect(() => {
    const onScroll = () => {
      if (scrollTop() > 8 && !refreshing) {
        pulling.current = false;
        setPull(0);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [refreshing]);

  const progress = Math.min(1, pull / PULL_THRESHOLD);
  const showHint = pull > 8 || refreshing;

  return (
    <div
      className="relative"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div
        className="pointer-events-none sticky top-0 z-[30] flex justify-center overflow-hidden"
        style={{ height: showHint ? Math.max(pull, refreshing ? 56 : 0) : 0 }}
        aria-hidden={!showHint}
      >
        <div
          className="flex flex-col items-center justify-end pb-2 pt-1"
          style={{
            opacity: refreshing ? 1 : 0.35 + progress * 0.65,
            transform: `translateY(${Math.max(0, (pull || (refreshing ? 40 : 0)) - 48)}px)`,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mascot/pip-hop.gif"
            alt=""
            width={36}
            height={36}
            className={[
              "h-9 w-9 object-contain",
              refreshing ? "animate-pulse" : "",
            ].join(" ")}
            style={{
              transform: refreshing ? undefined : `rotate(${progress * 180}deg)`,
            }}
          />
          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lavender-deep">
            {refreshing
              ? "Refreshing…"
              : progress >= 1
                ? "Release to refresh"
                : "Pull to refresh"}
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}
