import { parseTaskStartMinutes } from "@/lib/task-time";
import type { StudyTask } from "@/lib/types";

const STOP = new Set([
  "the",
  "and",
  "with",
  "for",
  "from",
  "start",
  "open",
  "pick",
  "write",
  "complete",
  "hands",
  "on",
]);

/** Strip times / Top Priority / To Do prefixes for fuzzy match. */
export function coreSubject(title: string): string {
  let s = title.toLowerCase();
  s = s.replace(
    /^\s*\d{1,2}:\d{2}(?:\s*(?:to|–|-|→)\s*\d{1,2}:\d{2})?\s*/i,
    "",
  );
  s = s.replace(/^(top\s*priority\s*\d+|to\s*do\s*\d+)\s*:?\s*/i, "");
  s = s.replace(/[^a-z0-9\u0980-\u09FF\s]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

function stemTokens(core: string): string[] {
  return core
    .split(" ")
    .map((w) => w.replace(/(ing|ed|s)$/i, ""))
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function isMetaRow(title: string): boolean {
  return /^(top\s*priority\s*\d+|to\s*do\s*\d+)\s*:/i.test(title.trim());
}

function similar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const ta = stemTokens(a);
  const tb = stemTokens(b);
  if (!ta.length || !tb.length) return false;
  const setA = new Set(ta);
  const hit = tb.filter((w) => setA.has(w)).length;
  const ratio = hit / Math.max(Math.min(ta.length, tb.length), 1);
  // "cooking food" vs "start cooking" → cooking match
  return hit >= 1 && ratio >= 0.5;
}

/**
 * Display-only dedupe: drop Top Priority / To Do rows that mirror a real timed
 * (or earlier) task. Never mutates stored plans.
 */
export function dedupeTasksForDisplay(tasks: StudyTask[]): StudyTask[] {
  const ranked = [...tasks].sort((a, b) => {
    const score = (t: StudyTask) => {
      let s = 0;
      if (t.isFrog) s += 8;
      if (parseTaskStartMinutes(t.title) != null) s += 4;
      if (!isMetaRow(t.title)) s += 2;
      if (t.completed) s += 1;
      return s;
    };
    return score(b) - score(a);
  });

  const kept: StudyTask[] = [];
  const keptCores: string[] = [];

  for (const task of ranked) {
    const core = coreSubject(task.title);
    if (!core) {
      kept.push(task);
      continue;
    }
    const dup = keptCores.some((c) => similar(c, core));
    if (dup && isMetaRow(task.title)) continue;
    kept.push(task);
    keptCores.push(core);
  }

  const idOrder = new Map(tasks.map((t, i) => [t.id, i]));
  return kept.sort(
    (a, b) => (idOrder.get(a.id) ?? 0) - (idOrder.get(b.id) ?? 0),
  );
}
