export const studyDay = (lesson: number) =>
  Math.floor((lesson - 1) / 6) * 4 + [1, 1, 2, 3, 3, 4][(lesson - 1) % 6];
export const endOfDay = (lesson: number) =>
  lesson === 180 || studyDay(lesson) !== studyDay(lesson + 1);
export const hourPlan = (lesson: number) =>
  [
    "10 min recall · 20 min per lesson · 10 min speaking without notes",
    "10 min recall · 25 min lesson · 15 min listening and repeating · 10 min writing",
    "10 min recall · 20 min per lesson · 10 min writing from memory",
    "15 min unit review · 15 min unseen listening · 15 min role-play · 15 min writing and corrections",
  ][(studyDay(lesson) - 1) % 4];
export const bridgeKey = (owner: string) =>
  "practice:" + owner + ":french:bridge";
