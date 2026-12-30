import { resolveApiBase } from "./api-base";
import { getSessionUser, getToken } from "./session";
import { read, store } from "./practice";
export type Lesson = {
  revision?: string | null;
  day: number;
  reading: boolean;
  listening: boolean;
  speaking: boolean;
  writing: boolean;
  written: string;
  spoken: string;
};
export const frenchKey = (owner: string, day: number) =>
  "practice:" + owner + ":french:" + day;
export const cacheKey = (owner: string) =>
  "practice:" + owner + ":french:account";
export class Conflict extends Error {
  constructor(public remote: Lesson) {
    super("This lesson changed on another device.");
  }
}
export async function frenchRequest(owner: string, item?: Lesson) {
  if (owner !== getSessionUser()?.id) throw Error("Sign in again.");
  const res = await fetch(resolveApiBase() + "/practice-tracks?track=french", {
    method: item ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + getToken(),
      ...(item ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
    body: item ? JSON.stringify(item) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (owner !== getSessionUser()?.id) throw Error("Account changed.");
  if (res.status === 409) {
    const { lesson } = await res.json();
    if (lesson) throw new Conflict(lesson);
  }
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "French language is disabled for your account."
        : "Could not sync this lesson.",
    );
  return res.json();
}
const locks = new Map<string, Promise<Lesson | undefined>>();
export function flush(owner: string, day: number): Promise<Lesson | undefined> {
  const key = frenchKey(owner, day);
  const prior = locks.get(key);
  if (prior)
    return prior.then((saved) => (read(key, null) ? flush(owner, day) : saved));
  const send = async () => {
    const pending = read<Lesson | null>(key, null);
    if (!pending) return;
    let saved: Lesson;
    try {
      saved = (await frenchRequest(owner, pending)).lesson;
    } catch (e) {
      if (
        !(e instanceof Conflict) ||
        !Object.keys(pending).every(
          (k) =>
            k === "revision" ||
            pending[k as keyof Lesson] === e.remote[k as keyof Lesson],
        )
      )
        throw e;
      saved = e.remote;
    }
    if (!saved?.revision) throw Error("Missing sync receipt");
    const latest = read<Lesson | null>(key, null);
    if (JSON.stringify(latest) === JSON.stringify(pending)) store(key, null);
    else if (latest && latest.revision === pending.revision)
      store(key, { ...latest, revision: saved.revision });
    store(cacheKey(owner), [
      saved,
      ...read<Lesson[]>(cacheKey(owner), []).filter((x) => x.day !== day),
    ]);
    return saved;
  };
  const promise = send().finally(() => locks.delete(key));
  locks.set(key, promise);
  return promise;
}
