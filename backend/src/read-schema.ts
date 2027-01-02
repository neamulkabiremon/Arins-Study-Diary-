import { z } from "zod";
const line = (n: number) => z.string().trim().min(1).max(n);
const guide = z
  .object({
    title: line(120),
    author: line(90),
    overview: line(700),
    ideas: z
      .array(
        z
          .object({ title: line(85), body: line(450), question: line(200) })
          .strict(),
      )
      .length(4),
    scenario: line(500),
    caution: line(300),
    action: line(160),
  })
  .strict();
const exercise = z
  .object({
    name: line(100),
    why: line(600),
    task: line(190),
    check: line(260),
  })
  .strict();
const practice = z
  .object({
    mastery: z
      .object({
        level: z.number().int().min(0).max(5),
        due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        attempts: z.number().int().positive(),
      })
      .strict()
      .optional(),
    response: z.string().max(1000),
    done: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .strict();
const state = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,50}$/),
    guide: guide.optional(),
    extra: z.array(exercise).max(100).optional(),
    journal: z.record(z.string().regex(/^\d{1,3}$/), practice).optional(),
    view: z.enum(["Overview", "Lessons", "Recall", "Apply"]).optional(),
    cursor: z.number().int().min(0).max(200).optional(),
    note: z.string().max(2000).optional(),
    saved: z.boolean().optional(),
    finished: z.boolean().optional(),
    reviews: z
      .array(
        z
          .object({
            level: z.number().int().min(0).max(5),
            due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          })
          .strict(),
      )
      .length(4)
      .optional(),
  })
  .strict();
export const library = z
  .array(state)
  .max(110)
  .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length);
