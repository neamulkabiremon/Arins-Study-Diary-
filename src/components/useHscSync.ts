import { useEffect, useState, useRef } from "react";
import { getSessionUser, getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";
import { read, store } from "@/lib/practice";
import type { Tracker } from "@/lib/hsc";
import { same, mergeTracker } from "@/lib/hsc-merge";

type Snapshot = { version: string | null; value: Tracker | null };
export function useHscSync(
  owner: string,
  key: string,
  set: (data: Tracker | null) => void,
) {
  const [status, report] = useState(
    owner === "demo" ? "Demo · This device only" : "Checking account…",
  );
  const trigger = useRef(() => {});
  useEffect(() => {
    if (owner === "demo") return;
    const baseline = "study-sync:" + owner + ":hsc2027";
    let busy = false,
      again = false,
      closed = false;
    const current = () => getSessionUser()?.id === owner;
    const load = () => read<Tracker | null>(key, null);
    async function request(body?: Snapshot): Promise<Snapshot> {
      if (!current()) throw Error();
      const res = await fetch(resolveApiBase() + "/study-sync?key=hsc2027", {
        method: body ? "POST" : "GET",
        cache: "no-store",
        headers: {
          Authorization: "Bearer " + getToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      if (res.status === 409 && !again) {
        again = true;
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      if (!res.ok || !current()) throw Error();
      const snap = await res.json();
      if (!("value" in snap) || !("version" in snap)) throw Error();
      return snap;
    }
    async function run() {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        const cloud = await request();
        if (!current()) return;
        const local = load(),
          base = read<Tracker | null>(baseline, null);
        const merged = mergeTracker(base, local, cloud.value);
        const result =
          same(merged, cloud.value) || !merged
            ? cloud
            : await request({ version: cloud.version, value: merged });
        if (!current()) return;
        // Never replace a newer tap or another tab's import with a late response.
        if (!same(read(baseline, null), base)) {
          again = true;
          return;
        }
        const latest = load();
        if (!same(latest, local)) {
          if (latest && result.value && result !== cloud) {
            const updated = mergeTracker(local, latest, result.value);
            if (!store(key, updated)) throw Error();
            if (!closed) set(updated);
            if (!store(baseline, result.value)) throw Error();
          }
          again = true;
          return;
        }
        if (result.value) {
          if (!same(local, result.value) && !store(key, result.value))
            throw Error();
          if (!closed && !same(local, result.value)) set(result.value);
          if (!same(base, result.value) && !store(baseline, result.value))
            throw Error();
        }
        if (!closed)
          report(result.value ? "Saved to account ✓" : "Account checked");
      } catch {
        if (!closed)
          report(
            load()
              ? "Saved on device · Sync pending · Retry"
              : "Couldn’t check account · Retry",
          );
      } finally {
        busy = false;
        if (again && !closed) {
          again = false;
          void run();
        }
      }
    }
    function refresh() {
      if (!document.hidden) void run();
    }
    trigger.current = () => {
      report("Syncing…");
      void run();
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    void run();
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner, key, set]);
  return { status, retry: () => trigger.current() };
}
