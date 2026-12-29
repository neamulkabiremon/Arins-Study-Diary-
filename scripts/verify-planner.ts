import assert from "node:assert/strict";
import {
  mergeRows,
  validateRows,
  blockTitle,
  splitBlock,
  conflicts,
} from "../src/lib/schedule";
import { examRows, type Exam } from "../src/lib/exam";
import { inQuietHours, reciprocal } from "../backend/src/notification-policy";
import { examDay, suggest } from "../backend/src/routes/draft";
import { confirmPlanSchema } from "../backend/src/schema";

const arin = "arinmahi765@gmail.com";
assert.deepEqual(
  ["2026-12-18", "2026-12-19", "2027-01-04", "2027-01-05"].map((day) =>
    examDay(arin, day),
  ),
  [false, true, true, false],
);
assert.equal(examDay("another@example.org", "2026-12-20"), false);
const rows = suggest([], true);
assert.equal(validateRows(rows), "");
assert.equal(rows.filter((x) => x.isFrog).length, 1);
const lesson = {
  ...rows[0],
  title: blockTitle("Private tutor", "15:00", "16:00"),
};
assert.equal(conflicts([...rows, lesson]).length, 1);
assert.equal(
  conflicts([{ ...lesson, title: blockTitle("A", "14:00", "15:00") }, lesson])
    .length,
  0,
);
assert.equal(mergeRows(rows, rows).length, rows.length);
assert.equal(
  mergeRows(rows, [{ ...lesson, isFrog: true }]).filter((t) => t.isFrog).length,
  1,
);
assert.deepEqual(splitBlock(blockTitle("Physics", "21:30", "00:00")), {
  name: "Physics",
  start: "21:30",
  end: "00:00",
});
const parsed = confirmPlanSchema.parse({ tasks: rows, expectedRevision: null });
assert.equal(parsed.tasks[0].clientId, rows[0].clientId);
assert.equal(confirmPlanSchema.safeParse({ tasks: [] }).success, false);
const exam: Exam = {
  id: "test",
  name: "Physics",
  date: "2027-01-17",
  start: "2027-01-10",
  chapters: [{ name: "Motion", state: "Weak", review: "" }],
  scores: [],
  mistakes: [],
  lesson: "Tutor",
  days: [0],
  from: "09:00",
  until: "10:00",
};
assert.equal(examRows([exam], "2027-01-10").length, 2);
assert.equal(examRows([exam], "2027-01-18").length, 0);
assert.equal(
  reciprocal({ _id: "a", partnerId: "b" }, { _id: "b", partnerId: "c" }),
  false,
);
assert.equal(
  reciprocal({ _id: "a", partnerId: "b" }, { _id: "b", partnerId: "a" }),
  true,
);
assert.equal(inQuietHours("02:00", "22:00", "07:00"), true);
assert.equal(inQuietHours("07:00", "22:00", "07:00"), false);
assert.equal(inQuietHours("13:30", "13:00", "14:00"), true);
console.log("Planner, exam, notification and partner checks passed");
import { buildDayIcs } from "../src/lib/ics";
import { computeEndOfDayScore } from "../backend/src/scoring";
assert.match(
  buildDayIcs("2026-12-31", [{ title: blockTitle("Study", "21:00", "00:30") }]),
  /DTEND;TZID=Asia\/Dhaka:20270101T003000/,
);
const undone = rows.map((r, i) => ({
  ...r,
  id: String(i),
  sortOrder: i,
  completed: false,
}));
assert.equal(computeEndOfDayScore(undone, false).penalty, 0);
assert.equal(computeEndOfDayScore(undone, true).penalty, 50);
const extra = {
  lesson: "Math",
  from: "15:00",
  until: "16:00",
  days: [0],
  optional: true,
};
const adjusted: Exam = {
  ...exam,
  lessons: [extra],
  chapters: [{ ...exam.chapters[0], review: "2027-01-12" }],
};
assert.deepEqual(
  examRows([adjusted], "2027-01-10").map((t) => t.title),
  ["9:00 AM–10:00 AM · Tutor", "3:00 PM–4:00 PM · Optional · Math"],
);
assert.equal(
  examRows(
    [{ ...adjusted, lessons: [{ ...extra, skip: ["2027-01-10"] }] }],
    "2027-01-10",
  ).length,
  1,
);
assert.equal(
  examRows([adjusted], "2027-01-12")[0].title,
  "Physics · Revise Motion",
);
import {shorterBlock} from "../src/lib/schedule";
assert.equal(shorterBlock(blockTitle("Motion","23:30","00:30"),45),"11:30 PM–11:45 PM · Motion");
assert.equal(shorterBlock(blockTitle("Short","17:00","17:10"),5),null);
import {resolveNudgePrefs} from "../backend/src/routes/nudge-prefs";
import {computeScore as browserScore} from "../src/lib/scoring";
const defaults=resolveNudgePrefs();
assert(!defaults.shareTasks&&!defaults.shareNotebook&&!defaults.penalties);
assert.equal(computeEndOfDayScore(undone).penalty,0);
const gentle=[{...undone[0],title:"Study",isFrog:true,completed:true},{...undone[1],title:"2:00 PM–9:00 PM · Sleep",completed:false,isFrog:false},{...undone[2],title:"Break",completed:false,isFrog:false}];
assert.equal(computeEndOfDayScore(gentle,true).total,100);
assert.equal(browserScore(gentle).total,100);
console.log("Sharing defaults and recovery scoring passed");
import {rate,after,type Card} from "../src/lib/practice";
const practice:Card={id:"test",q:"test",a:"a",source:"",subject:"Test",attempts:0,due:after(0),wins:0,mistake:false};
const missed=rate(practice,false);
assert.equal(missed.due,after(1));assert(missed.mistake);
assert.equal(rate(rate(missed,true),true).mistake,false);
