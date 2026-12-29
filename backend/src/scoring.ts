import type { StudyTaskDoc } from "./types.js";

/** End-of-day: finish fewer than this many tasks → penalty (when plan had enough tasks). */
export const LOW_COMPLETION_MIN_TASKS = 3;
export const LOW_COMPLETION_PENALTY = 50;

export function countsForStudy(task:{title:string}) {
 const name=(task.title??"").replace(/^\s*\d{1,2}:\d\d\s*(?:am|pm)?\s*[–—-]\s*\d{1,2}:\d\d\s*(?:am|pm)?\s*[·•:]?\s*/i,"").trim();
 return !/^(?:(?:sleep|nap|break|rest|breakfast|lunch|dinner|meal|tea break|short break|sleep prep|ঘুম|বিরতি|বিশ্রাম|নাস্তা)(?:$|\s*[/·,+&-])|(?:break|rest) for \d)/i.test(name);
}

export function computeScore(tasks: StudyTaskDoc[]) {
  tasks = tasks.filter(countsForStudy);
  const totalCount = tasks.length;
  if (totalCount === 0) {
    return {
      total: 0,
      studyStar: false,
      fullPlan: false,
      completedCount: 0,
      totalCount: 0,
    };
  }
  const frog = tasks.find((t) => t.isFrog);
  const others = tasks.filter((t) => !t.isFrog);
  const frogIsOnly = Boolean(frog) && others.length === 0;
  const frogPoints = frog ? (frogIsOnly ? 100 : 50) : 0;
  const otherPool = frog ? (frogIsOnly ? 0 : 50) : 100;
  const otherTaskPoints = others.length > 0 ? otherPool / others.length : 0;
  const frogEarned = frog?.completed ? frogPoints : 0;
  const otherTasksEarned =
    others.filter((t) => t.completed).length * otherTaskPoints;
  const total = frogEarned + otherTasksEarned;
  const completedCount = tasks.filter((t) => t.completed).length;
  // Challenge: Study Star only when every task is done
  const fullPlan = completedCount === totalCount;
  return {
    total,
    studyStar: fullPlan,
    fullPlan,
    completedCount,
    totalCount,
  };
}

/**
 * Nightly / closed-day score. If the plan had ≥3 tasks and fewer than 3
 * were completed → −50 points (applies to Arin & Emon).
 */
export function computeEndOfDayScore(tasks: StudyTaskDoc[],penalties=false) {
  const base = computeScore(tasks);
  const applies =
    base.totalCount >= LOW_COMPLETION_MIN_TASKS &&
    base.completedCount < LOW_COMPLETION_MIN_TASKS;
  const penalty = penalties && applies ? LOW_COMPLETION_PENALTY : 0;
  return {
    ...base,
    penalty,
    total: base.total - penalty,
  };
}
