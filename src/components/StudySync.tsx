"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSessionUser, getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";

type Snapshot = { version: string | null; value: unknown };
export function StudySync({
  owner,
  resource,
  value,
  apply,
}: {
  owner: string;
  resource: string;
  value: unknown;
  apply: (v: unknown) => void;
}) {
  const reading = resource === "read";
  const autoSync = resource === "bridge" || reading;
  const permission = autoSync
    ? "practice:" + owner + ":" + resource + "-sync"
    : resource === "cards"
      ? "practice:" + owner + ":sync-cards"
      : "study-cloud:" + owner;
  const key = "study-sync:" + owner + ":" + resource;
  const [enabled, enable] = useState(
    () =>
      owner !== "demo" &&
      (localStorage.getItem(permission) === "yes" ||
        (autoSync && localStorage.getItem(permission) === null)),
  );
  const [message, set] = useState("Checking saved copy…"),
    [conflict, choose] = useState<Snapshot | null>(null),
    [tick, retry] = useState(0);
  useEffect(() => {
    const sync = () =>
      enable(
        localStorage.getItem(permission) === "yes" ||
          (autoSync && localStorage.getItem(permission) === null),
      );
    window.addEventListener("study-sync", sync);
    return () => window.removeEventListener("study-sync", sync);
  }, [owner, permission, autoSync]);
  const serialized = JSON.stringify(value);
  const current = useRef({ serialized, apply });
  current.current = { serialized, apply };
  const busy = useRef(false);
  const remember = useCallback(
    (s: Snapshot) => {
      localStorage.setItem(key, JSON.stringify(s));
    },
    [key],
  );
  const accept = useCallback(
    (s: Snapshot) => {
      current.current.apply(s.value);
      remember(s);
      choose(null);
      set("Synced");
    },
    [remember],
  );
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => retry((i) => i + 1);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [enabled]);
  const baseline = useRef<Snapshot | undefined>(undefined);
  useEffect(() => {
    if (!enabled || conflict) return;
    let stop = false;
    async function run() {
      if (
        stop ||
        getSessionUser()?.id !== owner ||
        (autoSync
          ? localStorage.getItem(permission) === "no"
          : localStorage.getItem(permission) !== "yes")
      )
        return;
      if (busy.current) {
        timer = setTimeout(run, 300);
        return;
      }
      busy.current = true;
      try {
        const base: Snapshot = baseline.current ??
          JSON.parse(localStorage.getItem(key) || "null") ?? {
            version: null,
            value:
              resource === "exams" || resource === "cards" || autoSync
                ? []
                : null,
          };
        baseline.current = base;
        const changed = JSON.stringify(base.value) !== serialized;
        set(changed ? "Saving…" : "Checking saved copy…");
        const response = await fetch(
          resolveApiBase() + "/study-sync?key=" + encodeURIComponent(resource),
          {
            method: changed ? "POST" : "GET",
            cache: "no-store",
            headers: {
              Authorization: "Bearer " + getToken(),
              "Content-Type": "application/json",
            },
            body: changed
              ? JSON.stringify({
                  version: base.version,
                  value: JSON.parse(serialized),
                })
              : undefined,
            signal: AbortSignal.timeout(12000),
          },
        );
        if (!response.ok && response.status !== 409) throw Error();
        const data: Snapshot = await response.json();
        if (getSessionUser()?.id !== owner) return;
        if (response.ok && changed) {
          baseline.current = data;
          remember(data);
        }
        if (stop || current.current.serialized !== serialized) return;
        if (
          response.status === 409 &&
          JSON.stringify(data.value) !== serialized
        ) {
          choose(data);
          return;
        }
        if (!changed && data.version !== base.version) {
          baseline.current = data;
          accept(data);
        } else {
          baseline.current = data;
          remember(data);
          set("Synced");
        }
      } catch {
        if (!stop)
          set(
            navigator.onLine
              ? "Sync failed · Retry"
              : "Offline · Retry when connected",
          );
      } finally {
        busy.current = false;
      }
    }
    let timer = setTimeout(run, reading ? 450 : autoSync ? 150 : 450);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [
    serialized,
    reading,
    autoSync,
    permission,
    enabled,
    tick,
    conflict,
    key,
    resource,
    owner,
    accept,
    remember,
  ]);
  if (owner === "demo") return null;
  if (!enabled)
    return (
      <button
        className="tool"
        onClick={() => {
          if (
            confirm(
              reading
                ? "Sync your reading notes, guides and progress to your account?"
                : autoSync
                  ? "Sync your extension checklist to your account?"
                  : resource === "cards"
                    ? "Sync flashcards, mistakes and review schedules privately to your account?"
                    : "Sync your exam records and unconfirmed drafts privately to your FrogoDay account on this device?",
            )
          ) {
            localStorage.setItem(permission, "yes");
            window.dispatchEvent(new Event("study-sync"));
          }
        }}
      >
        {resource === "cards"
          ? "Sync my flashcards across devices"
          : "Enable private cloud sync"}
      </button>
    );
  return (
    <div className="text-sm text-ink-muted" role="status">
      {(autoSync || resource === "cards") && (
        <div className="flex items-center gap-3">
          <strong>
            {reading
              ? "Reading sync"
              : autoSync
                ? "Extension sync"
                : "Flashcard sync"}
          </strong>
          <button
            className="underline"
            onClick={() => {
              if (autoSync) localStorage.setItem(permission, "no");
              else localStorage.removeItem(permission);
              enable(false);
              window.dispatchEvent(new Event("study-sync"));
            }}
          >
            Stop syncing this device
          </button>
        </div>
      )}
      {conflict ? (
        <div className="panel">
          Another device saved changes. Compare both versions before choosing.
          {reading &&
            [value, conflict.value].map((v, i) =>
              Array.isArray(v) ? (
                <p key={i}>
                  {i ? "Account" : "This device"} · {v.length} books with
                  activity ·{" "}
                  {v.reduce(
                    (n, x) =>
                      n +
                      Object.values(x.journal ?? {}).filter(
                        (e) => (e as { done?: string }).done,
                      ).length,
                    0,
                  )}{" "}
                  exercises tried · {v.filter((x) => x.note).length} notes
                </p>
              ) : null,
            )}
          <details>
            <summary>Preview this device</summary>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all">
              {JSON.stringify(value, null, 2)}
            </pre>
          </details>
          <button
            className="tool"
            onClick={() => {
              const link = document.createElement("a");
              link.href = URL.createObjectURL(
                new Blob(
                  [
                    JSON.stringify(
                      { local: value, cloud: conflict.value },
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                ),
              );
              link.download = "frogo-backup-" + resource + ".json";
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            }}
          >
            Download both versions
          </button>
          <details>
            <summary>Preview cloud copy</summary>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all">
              {JSON.stringify(conflict.value, null, 2)}
            </pre>
            <ul>
              {(Array.isArray(conflict.value)
                ? conflict.value
                : ((conflict.value as { tasks?: { title: string }[] } | null)
                    ?.tasks ?? [])
              ).map((x, i) => (
                <li key={i}>
                  {typeof x === "number"
                    ? "Day " + (121 + x)
                    : x.guide?.title ||
                      (reading && x.id) ||
                      x.name ||
                      x.title ||
                      ("q" in x ? String(x.q) : "")}
                </li>
              ))}
            </ul>
          </details>
          <button
            className="tool"
            onClick={() => {
              baseline.current = conflict;
              accept(conflict);
            }}
          >
            Use cloud
          </button>
          <button
            className="tool"
            onClick={() => {
              baseline.current = { ...conflict, value: undefined };
              choose(null);
              retry((i) => i + 1);
            }}
          >
            Keep this device
          </button>
        </div>
      ) : (
        <button className="tool" onClick={() => retry((i) => i + 1)}>
          {message}
        </button>
      )}
    </div>
  );
}
