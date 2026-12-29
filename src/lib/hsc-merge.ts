import { empty, initialTracker, papers, type Tracker } from "./hsc";

export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// Apply only local edits since the last successful sync. During first import,
// an empty device contributes no checks and cannot clear another device.
export function mergeTracker(
  base: Tracker | null,
  local: Tracker | null,
  remote: Tracker | null,
) {
  if (!local || same(local, base)) return remote;
  if (!remote || same(remote, base) || same(remote, local)) return local;
  const old = base ?? initialTracker();
  const out = structuredClone(remote);
  for (const field of ["confirmed", "deadline", "estimate"] as const) {
    if (local[field] !== old[field])
      Object.assign(out, { [field]: local[field] });
  }
  if (local.mocks?.length) {
    const byId = new Map(
      [...(remote.mocks ?? []), ...local.mocks].map((m) => [m.id, m]),
    );
    out.mocks = Array.from(byId.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }
  const remap = new Map<string, string>();
  for (const [paper, names] of Object.entries(local.extra)) {
    const offset = papers.find((p) => p.id === paper)?.chapters.length ?? 0;
    const dest = (out.extra[paper] ??= []);
    names.forEach((name, i) => {
      if (i < (old.extra[paper]?.length ?? 0)) return;
      const existing = dest.indexOf(name, old.extra[paper]?.length ?? 0);
      const idx =
        dest[i] === name ? i : existing >= 0 ? existing : dest.push(name) - 1;
      remap.set(paper + "-" + (offset + i), paper + "-" + (offset + idx));
    });
  }
  for (const [id, e] of Object.entries(local.entries)) {
    const before = old.entries[id] ?? empty();
    if (same(e, before)) continue;
    const key = remap.get(id) ?? id;
    const target = (out.entries[key] ??= empty());
    for (const field of ["priority", "name", "hidden"] as const)
      if (e[field] !== before[field])
        Object.assign(target, { [field]: e[field] });
    const progress = (x: typeof e) => [x.done, x.reviews];
    if (
      !same(progress(e), progress(before)) &&
      (same(progress(target), progress(before)) ||
        !target.done ||
        e.reviews.length > target.reviews.length)
    ) {
      target.done = e.done;
      target.reviews = e.reviews;
    }
    // Attempts are append-only. Keep repeated attempts, skipping a shared prefix.
    let i = before.scores.length;
    while (i < e.scores.length && same(e.scores[i], target.scores[i])) i++;
    target.scores.push(...e.scores.slice(i));
  }
  return out;
}
