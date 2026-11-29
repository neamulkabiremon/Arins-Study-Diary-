import type { ExtractedTaskDraft, TaskTag } from "@/lib/types";

export type PlanTemplate = {
  id: string;
  name: string;
  blurb: string;
  tasks: Array<{
    title: string;
    tags: TaskTag[];
    isFrog?: boolean;
    firstFiveMinutes?: string;
  }>;
};

/** Ready-made day shapes for procrastinators — not student-only. */
export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: "deep-work",
    name: "Deep work day",
    blurb: "One hard block first, then shallow work.",
    tasks: [
      {
        title: "9:00–11:00 Deep work on the hard project",
        tags: ["Work"],
        isFrog: true,
        firstFiveMinutes: "Open the file and write the next ugly draft sentence",
      },
      {
        title: "11:15–12:00 Clear inbox / messages",
        tags: ["Work"],
      },
      {
        title: "16:00–16:30 Plan tomorrow’s Frog",
        tags: ["Personal"],
      },
    ],
  },
  {
    id: "job-hunt",
    name: "Job hunt day",
    blurb: "Applications before scrolling.",
    tasks: [
      {
        title: "Send 3 tailored applications",
        tags: ["Work"],
        isFrog: true,
        firstFiveMinutes: "Open one job post and copy the requirements",
      },
      {
        title: "Update one resume bullet",
        tags: ["Work"],
      },
      {
        title: "Follow up on one old application",
        tags: ["Work"],
      },
    ],
  },
  {
    id: "freelance-monday",
    name: "Freelance Monday",
    blurb: "Client work, then admin.",
    tasks: [
      {
        title: "9:00–12:00 Client deliverable block",
        tags: ["Work"],
        isFrog: true,
        firstFiveMinutes: "Open the brief and list three must-haves",
      },
      {
        title: "Invoice / money check (15 min)",
        tags: ["Personal"],
      },
      {
        title: "Gym or walk 30 min",
        tags: ["Gym"],
      },
    ],
  },
  {
    id: "reset-day",
    name: "Reset day",
    blurb: "When you fell off — tiny wins only.",
    tasks: [
      {
        title: "Do the one thing I’ve been avoiding (25 min)",
        tags: ["Personal"],
        isFrog: true,
        firstFiveMinutes: "Set a 2-minute timer and start messy",
      },
      {
        title: "Drink water + short stretch",
        tags: ["Personal"],
      },
      {
        title: "Write tomorrow’s Frog before bed",
        tags: ["Personal"],
      },
    ],
  },
];

export function templateToDrafts(template: PlanTemplate): ExtractedTaskDraft[] {
  const stamp = Date.now();
  return template.tasks.map((t, i) => ({
    clientId: `tpl-${template.id}-${stamp}-${i}`,
    title: t.title,
    tags: t.tags,
    isFrog: Boolean(t.isFrog),
    firstFiveMinutes: t.firstFiveMinutes ?? null,
    uncertain: false,
  }));
}
