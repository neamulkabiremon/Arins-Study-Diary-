const PERM_KEY = "arin-notify-opt-in";
const FIRED_KEY = "arin-notify-fired";

export function notificationsOptedIn(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(PERM_KEY) === "1";
}

export async function requestNotificationOptIn(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  const result = await Notification.requestPermission();
  const ok = result === "granted";
  localStorage.setItem(PERM_KEY, ok ? "1" : "0");
  return ok;
}

export function disableNotificationOptIn() {
  localStorage.setItem(PERM_KEY, "0");
}

/** Fire browser notification ~15m before task start (Dhaka clock in title). */
export function maybeNotifyUpcomingTasks(
  tasks: Array<{ id: string; title: string; completed: boolean }>,
  parseStart: (title: string) => number | null,
  dhakaNowMinutes: number,
) {
  if (!notificationsOptedIn()) return;
  if (typeof window === "undefined" || Notification.permission !== "granted") {
    return;
  }
  let fired: Record<string, boolean> = {};
  try {
    fired = JSON.parse(localStorage.getItem(FIRED_KEY) || "{}") as Record<
      string,
      boolean
    >;
  } catch {
    fired = {};
  }

  for (const task of tasks) {
    if (task.completed) continue;
    const start = parseStart(task.title);
    if (start == null) continue;
    const remindAt = start - 15;
    // Within the 15-min window before start
    if (dhakaNowMinutes < remindAt || dhakaNowMinutes >= start) continue;
    const key = `${new Date().toISOString().slice(0, 10)}:${task.id}`;
    if (fired[key]) continue;
    try {
      new Notification("Study reminder · 15 min", {
        body: task.title,
        tag: key,
      });
      fired[key] = true;
    } catch {
      /* ignore */
    }
  }
  localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
}
