/**
 * Send Duo-strategy samples to Arin + Emon inboxes.
 * Usage: node backend/scripts/test-duo-both.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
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
const TASKS =
  "✓🐸 6:30–9:00 Math | ✓ Language | ○ Biology | ○ French | ○ NID Paper";

async function ai(role, name, kind, strategy) {
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
  });
  const arin = role === "arin";
  const system = `Duolingo Bangla reminder style. Frog mascot. Strategy=${strategy}.
${arin ? "PRIMARY Bangla." : "English primary; optional Bangla line."}
Psychology: tiny ask, streak heart, question engagement, no shame.
Return ONLY JSON: {"subject","greeting","hook","cta","banglaLine","buttonLabel","question"}
Keep fields short.`;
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
            content: `kind=${kind}\nname=${name}\nrole=${role}\ndayTasks=${TASKS}\nprogress=2/5\nfrog=Math\nmissed=Biology | French | NID`,
          },
        ],
      }),
    }),
  );
  const raw = new TextDecoder().decode(res.body);
  const text = JSON.parse(raw).content?.find((c) => c.type === "text")?.text || "";
  const cleaned = text.replace(/```json|```/g, "").trim();
  const a = cleaned.indexOf("{");
  const b = cleaned.lastIndexOf("}");
  return JSON.parse(cleaned.slice(a, b + 1));
}

function html(copy, who) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#f6f0fa;padding:24px;font-family:Georgia,serif;color:#2a2433;">
  <table width="100%" style="max-width:520px;margin:0 auto;background:#fff;border-radius:24px;border:1px solid #e8dcf3;">
  <tr><td style="height:6px;background:linear-gradient(90deg,#c4a0e8,#f0b7d0,#ffe0b5);"></td></tr>
  <tr><td style="padding:28px;text-align:center;">
  <a href="https://arins-study-diary.vercel.app/today" style="display:inline-block;padding:14px 24px;border-radius:14px;background:#7d5ba6;color:#fff;font-family:sans-serif;font-weight:800;text-decoration:none;">${copy.buttonLabel || "Open Today"}</a>
  <p style="font-size:48px;margin:16px 0 8px;">🐸</p>
  <p style="color:#6b5f7a;">${copy.greeting}</p>
  <h1 style="font-size:24px;margin:8px 0;">${copy.banglaLine || copy.subject}</h1>
  <p style="color:#6b5f7a;">${copy.hook}</p>
  <p style="margin:14px 0;padding:12px;background:#f3ebf9;border-radius:14px;font-weight:700;color:#5b3d82;">${copy.question || ""}</p>
  <p style="text-align:left;font-size:13px;max-width:280px;margin:12px auto;">${TASKS.replace(/ \| /g, "<br/>")}</p>
  <p>${copy.cta}</p>
  <p style="font-size:11px;color:#8a7f96;margin-top:18px;">TEST for ${who} · Duo strategy + full day tasks</p>
  </td></tr></table></body></html>`;
}

async function send(to, copy, who) {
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
    subject: `[TEST ${who}] ${copy.subject}`,
    text: `${copy.greeting}\n${copy.banglaLine}\n${copy.hook}\n${copy.question}\n${copy.cta}`,
    html: html(copy, who),
  });
}

const arin = await ai("arin", "Arin", "midday", "question");
const emon = await ai("emon", "Emon", "midday", "question");
console.log("Arin:", arin.subject);
console.log("Emon:", emon.subject);
await send(process.env.ARIN_EMAIL, arin, "Arin");
await send(process.env.EMON_EMAIL, emon, "Emon");
console.log("Sent to", process.env.ARIN_EMAIL, "and", process.env.EMON_EMAIL);
