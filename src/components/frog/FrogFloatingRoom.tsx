"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { FrogChatShell } from "@/components/frog/FrogChatShell";
import { Frog } from "@/components/illustrations/Frog";

type FrogRoomContextValue = {
  open: boolean;
  openRoom: () => void;
  closeRoom: () => void;
};

const FrogRoomContext = createContext<FrogRoomContextValue | null>(null);

export function FrogRoomProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const openRoom = useCallback(() => setOpen(true), []);
  const closeRoom = useCallback(() => setOpen(false), []);
  const value = useMemo(
    () => ({ open, openRoom, closeRoom }),
    [open, openRoom, closeRoom],
  );

  return (
    <FrogRoomContext.Provider value={value}>
      {children}
      {open ? (
        <FrogChatShell mode="overlay" onClose={closeRoom} openHistoryOnMount />
      ) : null}
    </FrogRoomContext.Provider>
  );
}

export function useFrogRoom() {
  const ctx = useContext(FrogRoomContext);
  if (!ctx) {
    throw new Error("useFrogRoom must be used within FrogRoomProvider");
  }
  return ctx;
}

/** Safe hook when provider may be absent (returns null openRoom). */
export function useFrogRoomOptional() {
  return useContext(FrogRoomContext);
}

export function FrogAiEntryButton({
  className = "",
  label = "Ask Frog AI",
}: {
  className?: string;
  label?: string;
}) {
  const room = useFrogRoomOptional();
  if (!room) return null;
  return (
    <button
      type="button"
      onClick={room.openRoom}
      className={[
        "inline-flex items-center justify-center gap-2 rounded-2xl border border-lavender-mid/40 bg-white/80 px-3 py-2 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft active:scale-[0.98]",
        className,
      ].join(" ")}
    >
      <Frog className="h-5 w-5" />
      {label}
    </button>
  );
}
