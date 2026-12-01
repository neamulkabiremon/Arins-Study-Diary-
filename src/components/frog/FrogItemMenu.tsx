"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

export type FrogMenuAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  shortcut?: string;
  disabled?: boolean;
  /** Opens nested items instead of firing onSelect */
  children?: FrogMenuAction[];
};

type MenuState =
  | null
  | {
      kind: "chat" | "project";
      id: string;
      x: number;
      y: number;
      actions: FrogMenuAction[];
    };

export function useFrogItemMenu() {
  const [menu, setMenu] = useState<MenuState>(null);
  const [submenu, setSubmenu] = useState<FrogMenuAction[] | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);

  function clearLongPress() {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function openMenu(opts: {
    kind: "chat" | "project";
    id: string;
    clientX: number;
    clientY: number;
    actions: FrogMenuAction[];
  }) {
    const pad = 8;
    const width = 220;
    const height = Math.min(360, opts.actions.length * 40 + 16);
    const x = Math.min(
      opts.clientX,
      Math.max(pad, window.innerWidth - width - pad),
    );
    const y = Math.min(
      opts.clientY,
      Math.max(pad, window.innerHeight - height - pad),
    );
    setSubmenu(null);
    setMenu({
      kind: opts.kind,
      id: opts.id,
      x,
      y,
      actions: opts.actions,
    });
  }

  function closeMenu() {
    setMenu(null);
    setSubmenu(null);
  }

  function longPressHandlers(opts: {
    kind: "chat" | "project";
    id: string;
    actions: () => FrogMenuAction[];
    onOpen?: () => void;
  }) {
    return {
      onPointerDown: (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        longPressFired.current = false;
        clearLongPress();
        const { clientX, clientY } = e;
        longPressTimer.current = window.setTimeout(() => {
          longPressFired.current = true;
          openMenu({
            kind: opts.kind,
            id: opts.id,
            clientX,
            clientY,
            actions: opts.actions(),
          });
          opts.onOpen?.();
        }, 480);
      },
      onPointerUp: clearLongPress,
      onPointerCancel: clearLongPress,
      onPointerMove: (e: ReactPointerEvent) => {
        // Cancel if finger drifts (scroll)
        if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearLongPress();
      },
      onContextMenu: (e: ReactMouseEvent) => {
        e.preventDefault();
        openMenu({
          kind: opts.kind,
          id: opts.id,
          clientX: e.clientX,
          clientY: e.clientY,
          actions: opts.actions(),
        });
      },
      didLongPress: () => longPressFired.current,
    };
  }

  return {
    menu,
    submenu,
    setSubmenu,
    openMenu,
    closeMenu,
    longPressHandlers,
  };
}

export function FrogItemMenuPortal({
  menu,
  submenu,
  onClose,
  onSelect,
  onOpenSubmenu,
  onBack,
}: {
  menu: MenuState;
  submenu: FrogMenuAction[] | null;
  onClose: () => void;
  onSelect: (actionId: string) => void;
  onOpenSubmenu: (actions: FrogMenuAction[]) => void;
  onBack: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function onPointer(e: PointerEvent) {
      if (ref.current && e.target instanceof Node && !ref.current.contains(e.target)) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const items = submenu ?? menu.actions;

  return (
    <div className="fixed inset-0 z-[100]" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-[#1a1424]/35 sm:bg-transparent"
        aria-label="Close menu"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="menu"
        className="absolute z-[101] min-w-[12.5rem] overflow-hidden rounded-2xl border border-white/10 bg-[#2a2438]/96 py-1.5 text-white shadow-soft backdrop-blur-md"
        style={{ left: menu.x, top: menu.y }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {submenu ? (
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-white/10"
            onClick={onBack}
          >
            <span aria-hidden>←</span>
            <span>Back</span>
          </button>
        ) : null}
        {items.map((a) => (
          <button
            key={a.id}
            type="button"
            role="menuitem"
            disabled={a.disabled}
            className={[
              "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm transition",
              a.danger ? "text-red-300 hover:bg-red-500/15" : "hover:bg-white/10",
              a.disabled ? "opacity-40" : "",
            ].join(" ")}
            onClick={() => {
              if (a.children?.length) {
                onOpenSubmenu(a.children);
                return;
              }
              onSelect(a.id);
            }}
          >
            <span className="flex h-5 w-5 items-center justify-center opacity-80">
              {a.icon ?? "·"}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{a.label}</span>
            {a.children?.length ? (
              <span className="text-white/40">›</span>
            ) : a.shortcut ? (
              <span className="text-[10px] font-semibold text-white/35">
                {a.shortcut}
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MoreDotsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <circle cx="6" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="18" cy="12" r="1.6" />
    </svg>
  );
}
