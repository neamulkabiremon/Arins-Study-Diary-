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

/** Soft browser nudges — never guilt. Timed tasks + morning Frog + evening plan. */
export function maybeNotifyUpcomingTasks(
  tasks: Array<{
    id: string;
    title: string;
    completed: boolean;
    isFrog?: boolean;
    remind?:boolean;
  }>,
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

  const day = new Date().toISOString().slice(0, 10);

  // Morning Frog (8:00–8:20 Dhaka)
  const frog = tasks.find((t) => t.isFrog && !t.completed);
  if (frog && dhakaNowMinutes >= 8 * 60 && dhakaNowMinutes < 8 * 60 + 20) {
    const key = `${day}:morning-frog`;
    if (!fired[key]) {
      try {
        new Notification("Your Frog is waiting", {
          body: `${frog.title} — start with two quiet minutes. Pip believes in you.`,
          tag: key,
        });
        fired[key] = true;
      } catch {
        /* ignore */
      }
    }
  }

  // Evening plan nudge (20:30–20:50)
  if (dhakaNowMinutes >= 20 * 60 + 30 && dhakaNowMinutes < 20 * 60 + 50) {
    const key = `${day}:evening-plan`;
    if (!fired[key]) {
      try {
        new Notification("Plan tomorrow tonight?", {
          body: "Two minutes to pick tomorrow’s Frog. Soft close to the day.",
          tag: key,
        });
        fired[key] = true;
      } catch {
        /* ignore */
      }
    }
  }

  for (const task of tasks) {
    if (task.completed||task.remind===false) continue;
    const start = parseStart(task.title);
    if (start == null) continue;
    const remindAt = start - 15;
    // Within the 15-min window before start
    if (dhakaNowMinutes < remindAt || dhakaNowMinutes >= start) continue;
    const key = `${day}:${task.id}`;
    if (fired[key]) continue;
    try {
      new Notification("Coming up in ~15 min", {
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
