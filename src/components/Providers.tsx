"use client";

import { getSessionUser, SESSION_UPDATED_EVENT } from "@/lib/session";
import { useSyncExternalStore, useEffect, type ReactNode } from "react";
import { AuthGate } from "@/components/AuthGate";
import { FrogRoomProvider } from "@/components/frog/FrogFloatingRoom";
import { DiaryProvider } from "@/lib/diary-store";

function subscribe(onChange: () => void) {
  window.addEventListener(SESSION_UPDATED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SESSION_UPDATED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
const currentOwner = () => getSessionUser()?.id ?? "guest";
export function Providers({
  children,
  demoMode,
}: {
  children: ReactNode;
  demoMode: boolean;
}) {
  const owner = useSyncExternalStore(subscribe, currentOwner, () => "guest");
  useEffect(() => {
    document.documentElement.dataset.theme =
      localStorage.getItem("frogo-theme") || "day";
  }, []);
  return (
    <AuthGate>
      <DiaryProvider key={owner} demoMode={demoMode}>
        <FrogRoomProvider>{children}</FrogRoomProvider>
      </DiaryProvider>
    </AuthGate>
  );
}
