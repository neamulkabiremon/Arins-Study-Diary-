/**
 * One-shot: generate AI-personalized sample mails and send to a test inbox.
 * Usage (from repo root): node backend/scripts/test-personalize-mail.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import nodemailer from "nodemailer";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "../..");

function loadEnv(path) {
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const i = t.indexOf("=");
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith("'") && v.endsWith("'")) ||
      (v.startsWith('"') && v.endsWith('"'))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[k] == null) process.env[k] = v;
  }
}

loadEnv(resolve(root, ".env"));

const TO = process.argv[2] || "neamulkabiremon@gmail.com";
const MODEL =
  process.env.BEDROCK_MODEL_ID ||
  "us.anthropic.claude-sonnet-4-5-20250929-v1:0";

async function aiCopy(kind, facts) {
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
  });
  const system = `You write study-diary emails EXACTLY in Duolingo's Bangla reminder style.
Mascot is a Frog. Slightly needy, funny, never mean.
PRIMARY: Bangla for subject + banglaLine + buttonLabel.
Return ONLY compact JSON (no markdown fences): {"subject","greeting","hook","cta","banglaLine","buttonLabel"}
Limits: subject ≤ 55 chars, greeting ≤ 40, hook ≤ 110, cta ≤ 90, banglaLine ≤ 70, buttonLabel ≤ 28.
Keep EVERY field short so JSON never truncates.`;

  const response = await client.send(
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
            content: `Write a ${kind} email.\nname=Arin\nrole=arin\n${facts}`,
          },
        ],
      }),
    }),
  );
  const raw = new TextDecoder().decode(response.body);
  const outer = JSON.parse(raw);
  let text = outer.content?.find((c) => c.type === "text")?.text || "";
  text = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("No JSON object in model reply: " + text.slice(0, 200));
  }
  const sliced = text.slice(start, end + 1);
  try {
    return JSON.parse(sliced);
  } catch (err) {
    throw new Error(
      "JSON parse failed: " +
        (err instanceof Error ? err.message : err) +
        " :: " +
        sliced.slice(0, 300),
    );
  }
}

function wrapHtml({ title, bangla, hook, cta, button, extra }) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#f6f0fa;padding:28px 12px;font-family:Georgia,serif;color:#2a2433;">
  <table width="100%" style="max-width:540px;margin:0 auto;background:#fff;border-radius:28px;border:1px solid #e8dcf3;overflow:hidden;">
    <tr><td style="height:6px;background:linear-gradient(90deg,#c4a0e8,#f0b7d0,#ffe0b5);"></td></tr>
    <tr><td style="padding:28px;text-align:center;">
      <a href="https://arins-study-diary.vercel.app/today" style="display:inline-block;padding:14px 26px;border-radius:16px;background:#7d5ba6;color:#fff;font-family:-apple-system,sans-serif;font-weight:800;text-decoration:none;">${button}</a>
      <p style="font-size:48px;margin:18px 0 8px;">🐸</p>
      <h1 style="margin:0 0 10px;font-size:26px;line-height:1.25;">${bangla || title}</h1>
      <p style="margin:0 0 14px;font-size:16px;color:#6b5f7a;">${hook}</p>
      ${extra || ""}
      <p style="margin:16px 0 0;font-size:15px;">${cta}</p>
      <p style="margin:22px 0 0;font-size:11px;color:#8a7f96;font-family:-apple-system,sans-serif;">TEST sample · AI regenerates unique copy each send</p>
    </td></tr>
  </table>
</body></html>`;
}

async function send(mail) {
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM || `"Arin's Study Diary" <diary@neamulkabiremon.com>`,
    to: TO,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}

function soft(kind) {
  if (kind === "nightly") {
    return {
      subject: "Arin, আজকের লিস্ট কেমন গেল?",
      greeting: "হেই Arin,",
      hook: "রাত ১১টা — নরম চেক-ইন। Frog আর টাস্ক নিচে।",
      cta: "কিছু বাদ গেলেও ঠিক — কালকের Frog নিতে পারো।",
      banglaLine: "হাজার অনুরোধেও লাভ হচ্ছে না 🙏",
      buttonLabel: "কালকের প্ল্যান",
    };
  }
  if (kind === "congrats") {
    return {
      subject: "Arin, আজ পুরো লিস্ট শেষ! ✨",
      greeting: "হেই Arin,",
      hook: "Frog সহ সব টিক — Study Star!",
      cta: "পানি খাও, স্ট্রেচ করো, রিওয়ার্ডস দেখো।",
      banglaLine: "অসাধারণ কাজ করেছ 💜",
      buttonLabel: "রিওয়ার্ডস দেখুন",
    };
  }
  return {
    subject: "⏰ Arin, কয়টা বাজে?",
    greeting: "হেই Arin,",
    hook: "১৫ মিনিট পর Math Frog। নরম রিমাইন্ডার।",
    cta: "আজকের পেজ খোলো, প্রথম পাঁচ মিনিট শুরু করো।",
    banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏",
    buttonLabel: "আজকের পেজ খুলুন",
  };
}

async function safeCopy(kind, facts, label) {
  try {
    const copy = await aiCopy(kind, facts);
    console.log(`${label} subject:`, copy.subject);
    return copy;
  } catch (err) {
    console.warn(`${label} AI fail → fallback:`, err.message?.slice(0, 120));
    return soft(label.includes("nightly") ? "nightly" : label.includes("congrats") ? "congrats" : "reminder");
  }
}

async function main() {
  console.log("Generating unique AI samples →", TO);

  const reminder = await safeCopy(
    "15-min study reminder",
    "task=6:30–9:00 Math\nisFrog=true\nmood=okay",
    "1) reminder",
  );

  const nightly = await safeCopy(
    "11pm evening wrap",
    "progress=4/6\nfrog=Math\nstreakDays=3\nmissed=Biology | French",
    "2) nightly",
  );

  const congrats = await safeCopy(
    "full-day Study Star congratulations",
    "progress=6/6\nfrog=Math\npoints=100",
    "3) congrats",
  );

  const reminder2 = await safeCopy(
    "15-min study reminder",
    "task=6:30–9:00 Math\nisFrog=true\nmood=okay",
    "4) reminder AGAIN",
  );
  console.log(
    "   same as #1?",
    reminder.subject === reminder2.subject ? "YES (rare)" : "NO — unique ✓",
  );

  await send({
    subject: `[TEST 1/3 reminder] ${reminder.subject}`,
    text: `${reminder.greeting}\n\n${reminder.banglaLine}\n${reminder.hook}\n${reminder.cta}`,
    html: wrapHtml({
      title: reminder.subject,
      bangla: reminder.banglaLine,
      hook: reminder.hook,
      cta: reminder.cta,
      button: reminder.buttonLabel || "আজকের পেজ খুলুন",
      extra: `<p style="margin:12px 0;padding:12px;background:#fff8f1;border-radius:14px;font-size:14px;"><strong>Frog</strong> · 6:30–9:00 Math · ~6:15</p>`,
    }),
  });

  await send({
    subject: `[TEST 2/3 nightly] ${nightly.subject}`,
    text: `${nightly.greeting}\n\n${nightly.banglaLine}\n${nightly.hook}\n4/6 done\n${nightly.cta}`,
    html: wrapHtml({
      title: nightly.subject,
      bangla: nightly.banglaLine,
      hook: nightly.hook,
      cta: nightly.cta,
      button: nightly.buttonLabel || "কালকের প্ল্যান",
      extra: `<p style="font-size:13px;color:#5b3d82;font-weight:700;">🔥 streak 3 · 4/6 done</p>
        <p style="text-align:left;font-size:14px;margin:12px auto;max-width:280px;">✓ Frog Math<br/>✓ Language<br/>○ Biology<br/>○ French</p>`,
    }),
  });

  await send({
    subject: `[TEST 3/3 congrats] ${congrats.subject}`,
    text: `${congrats.greeting}\n\n${congrats.banglaLine}\n${congrats.hook}\n${congrats.cta}`,
    html: wrapHtml({
      title: congrats.subject,
      bangla: congrats.banglaLine,
      hook: congrats.hook,
      cta: congrats.cta,
      button: congrats.buttonLabel || "রিওয়ার্ডস দেখুন",
      extra: `<p style="font-size:22px;font-weight:800;color:#5b3d82;">+100 pts · Study Star</p>`,
    }),
  });

  console.log("Sent 3 test emails to", TO);
}

main().catch((err) => {
  console.error("FAIL:", err.message || err);
  process.exit(1);
});
