/**
 * Send real-looking Duo-strategy samples using EACH person's own day plan.
 * Usage: node backend/scripts/test-duo-both.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
for (const line of readFileSync(resolve(root, ".env"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#") || !t.includes("=")) continue;
  const i = t.indexOf("=");
  let k = t.slice(0, i).trim();
  let v = t.slice(i + 1).trim();
  if (
    (v.startsWith("'") && v.endsWith("'")) ||
    (v.startsWith('"') && v.endsWith('"'))
  )
    v = v.slice(1, -1);
  if (process.env[k] == null) process.env[k] = v;
}

const MODEL = process.env.BEDROCK_MODEL_ID;
const URI = process.env.MONGODB_URI || process.env.MongoDbUri;
const DB = process.env.MONGODB_NAME || process.env.MongoDbName || "arins_study_diary";

function todayDhaka() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

function formatTasks(tasks) {
  return (tasks || []).map((t) => ({
    title: t.title,
    completed: Boolean(t.completed),
    isFrog: Boolean(t.isFrog),
  }));
}

function taskLine(tasks) {
  return tasks
    .slice(0, 10)
    .map((t) => `${t.completed ? "✓" : "○"}${t.isFrog ? "🐸" : ""} ${t.title}`)
    .join(" | ");
}

async function loadPeople() {
  const client = new MongoClient(URI);
  await client.connect();
  try {
    const db = client.db(DB);
    const users = await db
      .collection("users")
      .find({}, { projection: { role: 1, email: 1, displayName: 1 } })
      .toArray();
    const planDate = todayDhaka();
    const out = [];
    for (const role of ["arin", "emon"]) {
      const user = users.find((u) => u.role === role);
      if (!user) throw new Error(`Missing user role=${role}`);
      const ownerId = String(user._id);
      let plan = await db
        .collection("daily_plans")
        .findOne({ ownerId, planDate });
      if (!plan) {
        plan = await db
          .collection("daily_plans")
          .find({ ownerId })
          .sort({ planDate: -1 })
          .limit(1)
          .next();
      }
      if (!plan?.tasks?.length) {
        throw new Error(`No plan/tasks for ${role} (${ownerId})`);
      }
      const dayTasks = formatTasks(plan.tasks);
      const open = dayTasks.filter((t) => !t.completed);
      const frog = dayTasks.find((t) => t.isFrog);
      out.push({
        role,
        email: String(user.email).toLowerCase(),
        firstName: (user.displayName || (role === "arin" ? "Arin" : "Emon"))
          .split(/\s+/)[0],
        planDate: plan.planDate,
        dayTasks,
        done: dayTasks.length - open.length,
        total: dayTasks.length,
        frogTitle: frog?.title || null,
        missed: open.map((t) => t.title).slice(0, 5),
      });
    }
    return out;
  } finally {
    await client.close();
  }
}

async function ai(person, kind, strategy) {
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
  });
  const arin = person.role === "arin";
  const dayTasks = taskLine(person.dayTasks);
  const system = `You write Study Diary / Frog emails. Strategy=${strategy}.
${arin ? "PRIMARY Bangla." : "English primary; optional Bangla line."}
CRITICAL: Use ONLY this person's dayTasks below. Never invent or borrow the partner's subjects (Arin≠Emon plans).
Psychology: tiny ask, streak heart, question engagement, no shame.
Return ONLY JSON: {"subject","greeting","hook","cta","banglaLine","buttonLabel","question"}
Keep fields short. No TEST labels. No markdown.`;
  const res = await client.send(
    new InvokeModelCommand({
      modelId: MODEL,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 500,
        temperature: 0.95,
        system,
        messages: [
          {
            role: "user",
            content: `kind=${kind}
name=${person.firstName}
role=${person.role}
planDate=${person.planDate}
progress=${person.done}/${person.total}
frog=${person.frogTitle || "none"}
missed=${person.missed.join(" | ") || "none"}
dayTasks=${dayTasks}`,
          },
        ],
      }),
    }),
  );
  const raw = new TextDecoder().decode(res.body);
  const text =
    JSON.parse(raw).content?.find((c) => c.type === "text")?.text || "";
  const cleaned = text.replace(/```json|```/g, "").trim();
  const a = cleaned.indexOf("{");
  const b = cleaned.lastIndexOf("}");
  return JSON.parse(cleaned.slice(a, b + 1));
}

function html(copy, person) {
  const list = person.dayTasks
    .slice(0, 10)
    .map(
      (t) =>
        `${t.completed ? "✓" : "○"}${t.isFrog ? "🐸" : ""} ${escapeHtml(t.title)}`,
    )
    .join("<br/>");
  return `<!DOCTYPE html><html><body style="margin:0;background:#f6f0fa;padding:24px;font-family:Georgia,serif;color:#2a2433;">
  <table width="100%" style="max-width:520px;margin:0 auto;background:#fff;border-radius:24px;border:1px solid #e8dcf3;">
  <tr><td style="height:6px;background:linear-gradient(90deg,#c4a0e8,#f0b7d0,#ffe0b5);"></td></tr>
  <tr><td style="padding:28px;text-align:center;">
  <a href="https://arins-study-diary.vercel.app/today" style="display:inline-block;padding:14px 24px;border-radius:14px;background:#7d5ba6;color:#fff;font-family:sans-serif;font-weight:800;text-decoration:none;">${escapeHtml(copy.buttonLabel || "Open Today")}</a>
  <p style="font-size:48px;margin:16px 0 8px;">🐸</p>
  <p style="color:#6b5f7a;">${escapeHtml(copy.greeting || "")}</p>
  <h1 style="font-size:24px;margin:8px 0;">${escapeHtml(copy.banglaLine || copy.subject || "")}</h1>
  <p style="color:#6b5f7a;">${escapeHtml(copy.hook || "")}</p>
  <p style="margin:14px 0;padding:12px;background:#f3ebf9;border-radius:14px;font-weight:700;color:#5b3d82;">${escapeHtml(copy.question || "")}</p>
  <p style="text-align:left;font-size:13px;max-width:320px;margin:12px auto;line-height:1.55;">${list}</p>
  <p>${escapeHtml(copy.cta || "")}</p>
  </td></tr></table></body></html>`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function send(to, copy, person) {
  const port = Number(process.env.SMTP_PORT || 587);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await t.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject: String(copy.subject || "").replace(/^\[TEST[^\]]*\]\s*/i, "").trim(),
    text: `${copy.greeting}\n${copy.banglaLine || ""}\n${copy.hook}\n${copy.question || ""}\n${copy.cta}\n\n${person.dayTasks.map((x) => `${x.completed ? "✓" : "○"}${x.isFrog ? "🐸" : ""} ${x.title}`).join("\n")}`,
    html: html(copy, person),
  });
}

const people = await loadPeople();
for (const person of people) {
  console.log(
    `${person.role} ${person.planDate}:`,
    person.dayTasks.map((t) => t.title).join(" · "),
  );
  const copy = await ai(person, "midday", "question");
  console.log(`${person.firstName} subject:`, copy.subject);
  await send(person.email, copy, person);
  console.log("Sent →", person.email);
}
