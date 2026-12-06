/**
 * Send Good Night test mail to all diary users (Arin + Emon).
 * Usage: cd backend && npx tsx scripts/send-goodnight-test.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";
import { dayPartGreetingEmail } from "../src/mail/templates.ts";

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
  ) {
    v = v.slice(1, -1);
  }
  if (process.env[k] == null) process.env[k] = v;
}

process.env.DIARY_APP_URL =
  process.env.DIARY_APP_URL_DEPLOY ||
  process.env.DIARY_APP_URL ||
  "https://www.frogoday.com";

function todayDhaka() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

function tomorrowDhaka() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI missing");
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME || "arins_study_diary");
  const users = await db
    .collection("users")
    .find({ role: { $in: ["arin", "emon"] } })
    .toArray();

  const planDate = todayDhaka();
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const fromRaw = (process.env.SMTP_FROM || "frogo@frogoday.com").trim();
  const from =
    fromRaw.includes("<") && fromRaw.includes("@")
      ? fromRaw
      : `"Frogo" <${fromRaw.includes("@") ? fromRaw : "frogo@frogoday.com"}>`;

  console.log("From:", from);
  console.log("App URL:", process.env.DIARY_APP_URL);

  for (const u of users) {
    if (!u.email) continue;
    const role = u.role === "emon" ? "emon" : "arin";
    const firstName =
      (u.displayName || role).split(/\s+/)[0] ||
      (role === "arin" ? "Arin" : "Emon");
    const partnerRole = role === "arin" ? "emon" : "arin";
    const partner = users.find((x) => x.role === partnerRole);
    const partnerName =
      (partner?.displayName || partnerRole).split(/\s+/)[0] || partnerRole;

    const plan = await db.collection("plans").findOne({
      ownerId: String(u._id),
      planDate,
      confirmed: true,
    });
    const tasks = plan?.tasks ?? [];
    const frog = tasks.find((t) => t.isFrog);
    const done = tasks.filter((t) => t.completed).length;
    const tomorrow = await db.collection("plans").findOne({
      ownerId: String(u._id),
      planDate: tomorrowDhaka(),
    });

    const mail = dayPartGreetingEmail({
      part: "night",
      firstName,
      role,
      partnerName,
      planDate,
      frogTitle: frog?.title ?? null,
      done: tasks.length ? done : undefined,
      total: tasks.length || undefined,
      tomorrowLocked: Boolean(tomorrow?.confirmed),
      diaryUrl: process.env.DIARY_APP_URL,
    });

    const info = await transporter.sendMail({
      from,
      to: String(u.email).toLowerCase(),
      subject: `[TEST] ${mail.subject}`,
      text: mail.text,
      html: mail.html,
    });
    console.log("Sent →", u.email, info.messageId || "ok");
  }

  await client.close();
  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
