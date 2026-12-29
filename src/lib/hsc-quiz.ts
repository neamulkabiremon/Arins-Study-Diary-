import { getSessionUser, getToken } from "./session";
import { resolveApiBase } from "./api-base";
import { read, store } from "./practice";

export type Question = {
  q: string;
  options: string[];
  correct: number;
  why: string;
  source?: string;
};
export type Quiz = {
  id: string;
  date: string;
  started: number;
  finished?: number;
  mode: "Practice" | "Exam" | "Retry";
  items: Question[];
  answers: number[];
  flags: boolean[];
  submitted: boolean;
};
export type Summary = {
  value: Pick<Quiz, "id" | "date" | "started" | "mode" | "submitted">;
  points: number;
  total: number;
};
export type Copy = { version: string | null; value: Quiz };
export const points = (quiz: Quiz) =>
  quiz.items.filter((q, i) => q.correct === quiz.answers[i]).length;
export const pendingKey = (owner: string, chapter: string) =>
  "practice:" + owner + ":pending-mcq:" + chapter;
export async function quizApi(
  owner: string,
  chapter: string,
  id = "",
  body?: Copy,
) {
  if (getSessionUser()?.id !== owner) throw Error();
  const res = await fetch(
    resolveApiBase() +
      "/hsc-quiz?chapter=" +
      encodeURIComponent(chapter) +
      (id ? "&id=" + encodeURIComponent(id) : ""),
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + getToken(),
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify(body),
    },
  );
  if (getSessionUser()?.id !== owner) throw Error();
  if (res.status === 409) return { conflict: true };
  if (!res.ok) throw Error();
  return res.json();
}
// JSON property order may change when the server validates a snapshot.
function identical(a: Quiz, b: Quiz) {
  return (
    a.id === b.id &&
    a.finished === b.finished &&
    a.submitted === b.submitted &&
    JSON.stringify(a.answers) === JSON.stringify(b.answers) &&
    JSON.stringify(a.flags) === JSON.stringify(b.flags)
  );
}
const jobs = new Map<string, Promise<void>>();
// Keep only unsent work in browser storage. Drain in order even after navigation.
export function flushQuiz(owner: string, chapter: string): Promise<void> {
  const key = pendingKey(owner, chapter);
  const active = jobs.get(key);
  if (active) return active;
  const job = (async () => {
    for (;;) {
      const copy = read<Copy | null>(key, null);
      if (!copy) return;
      const id = copy.value.id;
      const response = await quizApi(owner, chapter, id, copy);
      const current = read<Copy | null>(key, null);
      if (
        !current ||
        current.value.id !== id ||
        current.version !== copy.version
      )
        return;
      if (response.conflict) {
        const remote = await quizApi(owner, chapter, id);
        const latest = read<Copy | null>(key, null);
        if (
          !latest ||
          latest.value.id !== id ||
          latest.version !== copy.version
        )
          return;
        // A lost acknowledgement is safe to replay. Preserve divergent edits as a separate attempt.
        if (identical(remote.value, latest.value)) {
          localStorage.removeItem(key);
          window.dispatchEvent(
            new CustomEvent("mcq-ack", {
              detail: { key, id, version: remote.version },
            }),
          );
        } else if (
          !store(key, {
            version: null,
            value: { ...latest.value, id: crypto.randomUUID() },
          })
        )
          throw Error();
        else
          window.dispatchEvent(
            new CustomEvent("mcq-ack", {
              detail: {
                key,
                id,
                version: null,
                newId: read<Copy>(key, latest).value.id,
              },
            }),
          );
        continue;
      }
      if (!response.version) throw Error();
      if (JSON.stringify(current) === JSON.stringify(copy))
        localStorage.removeItem(key);
      else if (!store(key, { ...current, version: response.version }))
        throw Error();
      window.dispatchEvent(
        new CustomEvent("mcq-ack", {
          detail: { key, id, version: response.version },
        }),
      );
    }
  })().finally(() => jobs.delete(key));
  jobs.set(key, job);
  return job;
}
