import type { ExtractedTaskDraft as Row } from "./types";

export function splitBlock(title: string) {
  const match =
    /^(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–—-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)\s*[·•:]?\s*/i.exec(
      title,
    );
  if (!match) return { name: title, start: "", end: "" };
  const time = (i: number) =>
    String(
      (Number(match[i]) % 12) + (match[i + 2].toUpperCase() === "PM" ? 12 : 0),
    ).padStart(2, "0") +
    ":" +
    match[i + 1];
  return { start: time(1), end: time(4), name: title.slice(match[0].length) };
}
export function blockTitle(name: string, start: string, end: string) {
  const format = (v: string) => {
    const [h, m] = v.split(":");
    return (Number(h) % 12 || 12) + ":" + m + (Number(h) >= 12 ? " PM" : " AM");
  };
  return start && end
    ? format(start) + "–" + format(end) + " · " + name.trim()
    : name;
}
export function conflicts(rows: Row[]) {
  const minutes = (s: string) =>
    Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const blocks = rows
    .map((t) => splitBlock(t.title))
    .filter((t) => t.start)
    .map((t) => ({ ...t, a: minutes(t.start), b: minutes(t.end) }))
    .sort((x, y) => x.a - y.a);
  const issues: string[] = [];
  for (const [i, t] of blocks.entries()) {
    if (t.a === t.b)
      issues.push("Choose different start and end times for " + t.name);
    for (const u of blocks.slice(i + 1))
      if (u.a < (t.b < t.a ? t.b + 1440 : t.b))
        issues.push(t.name + " overlaps " + u.name);
  }
  return issues;
}
export function validateRows(rows: Row[]) {
  const titles = rows.map((t) => t.title.trim().toLowerCase());
  if (rows.length > 30) return "Keep up to 30 tasks per day.";
  if (
    rows.some((t) => !splitBlock(t.title).name.trim() || t.title.length > 200)
  )
    return "Give each task a name within 200 characters.";
  if (new Set(titles).size !== titles.length)
    return "Give duplicate tasks different titles or times.";
  return conflicts(rows)[0] ?? "";
}
export function mergeRows(rows: Row[], added: Row[]) {
  const keys = new Set(rows.map((t) => t.title.trim().toLowerCase()));
  let frog = rows.some((t) => t.isFrog);
  const next = [...rows];
  for (const t of added) {
    const key = t.title.trim().toLowerCase();
    if (!key || keys.has(key)) continue;
    keys.add(key);
    next.push({
      ...t,
      clientId: crypto.randomUUID(),
      isFrog: !frog && t.isFrog,
    });
    frog ||= t.isFrog;
  }
  if (next.length && !frog) next[0] = { ...next[0], isFrog: true };
  return next;
}

// Only shorten a block chosen by the student. Preserve the start and calendar date.
export function shorterBlock(title:string,over:number){
 const {name,start,end}=splitBlock(title);
 if(!start||!end||!Number.isFinite(over)||over<=0)return null;
 const time=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
 const duration=(time(end)-time(start)+1440)%1440;
 if(duration<=15)return null;
 const finish=(time(start)+Math.max(15,duration-Math.ceil(over)))%1440;
 return blockTitle(name,start,String(Math.floor(finish/60)).padStart(2,"0")+":"+String(finish%60).padStart(2,"0"));
}
