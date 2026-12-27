import { apiToggleTask } from "./api";
import { getSessionUser } from "./session";
import { dhakaDateString } from "./dates";

type Entry = { id: string; completed: boolean; version: string };
export const queueEvent = "frogo-queue-change";
const key = () =>
  "frogo:checks:" + getSessionUser()?.id + ":" + dhakaDateString();
export function queued() {
  try {
    return JSON.parse(sessionStorage.getItem(key()) || "[]") as Entry[];
  } catch {
    return [];
  }
}
function store(rows: Entry[]) {
  sessionStorage.setItem(key(), JSON.stringify(rows));
  window.dispatchEvent(new Event(queueEvent));
}
let tail: Promise<unknown> = Promise.resolve();
function submit(entry: Entry) {
  const scope = key();
  const run = async () => {
    if (scope !== key() || !queued().some((e) => e.version === entry.version))
      return null;
    const result = await apiToggleTask(entry.id, entry.completed);
    if (scope !== key()) return null;
    store(queued().filter((e) => e.version !== entry.version));
    return result;
  };
  const next = tail.then(run, run);
  tail = next;
  return next;
}
export function queueCompletion(id: string, completed: boolean) {
  const row = { id, completed, version: crypto.randomUUID() };
  try {
    store([...queued().filter((e) => e.id !== id), row]);
  } catch {
    return apiToggleTask(id, completed);
  }
  return submit(row);
}
export async function retryChecks() {
  for (const row of queued()) await submit(row);
}
export function discardChecks() {
  store([]);
}
