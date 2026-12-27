import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { users, getDb, ObjectId } from "../mongo.js";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { sendMail } from "../mail/smtp.js";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request"), email: z.string().trim().email() }),
  z.object({ action: z.literal("verify") }),
  z.object({ action: z.literal("status") }),
  z.object({
    action: z.literal("finish"),
    code: z.string().regex(/^[a-f0-9]{64}$/),
    password: z.string().min(8).max(72).optional(),
  }),
]);

export async function accountMail(event: APIGatewayProxyEventV2) {
  const input = schema.parse(parseJsonBody(event));
  const col = await users();
  if (input.action === "status" || input.action === "verify") {
    const me = await requireUser(event);
    const user = await col.findOne({ _id: new ObjectId(me.id) });
    if (input.action === "status" || user?.verifiedEmail === me.email)
      return json(200, { verified: user?.verifiedEmail === me.email }, event);
  }
  if (input.action === "finish") {
    const reset = !!input.password;
    const filter = {
      "challenge.hash": digest(input.code),
      "challenge.expires": { $gt: new Date() },
      "challenge.purpose": reset ? "reset" : "verify",
      $expr: { $eq: ["$email", "$challenge.email"] },
    };
    const doc = await col.findOne(filter);
    const invalid = () =>
      json(
        400,
        {
          error:
            "This link has expired or was already used. Request a new one.",
        },
        event,
      );
    if (!doc || (reset && doc.role !== "member")) return invalid();
    if (input.password && Buffer.byteLength(input.password) > 72)
      return json(
        400,
        { error: "Use at most 72 bytes for your password." },
        event,
      );
    const update = input.password
      ? {
          passwordHash: await bcrypt.hash(input.password, 12),
          sessionVersion: (doc.sessionVersion ?? 0) + 1,
        }
      : {};
    const result = await col.updateOne(
      { ...filter, _id: doc._id },
      {
        $set: { verifiedEmail: doc.email, ...update },
        $unset: { challenge: "" },
      },
    );
    return result.modifiedCount ? json(200, { ok: true }, event) : invalid();
  }
  const verify = input.action === "verify";
  const email =
    input.action === "request"
      ? input.email.toLowerCase()
      : (await requireUser(event)).email;
  const now = Date.now();
  const limits = (await getDb()).collection("account_mail_limits");
  const ip = event.requestContext.http.sourceIp;
  const bucket = digest(ip + ":" + Math.floor(now / 3600000));
  const count = await limits.findOneAndUpdate(
    { bucket },
    { $inc: { requests: 1 }, $set: { time: new Date() } },
    { upsert: true, returnDocument: "after" },
  );
  if ((count?.requests ?? 0) > 12)
    return json(429, { error: "Please try again later." }, event);
  await limits.deleteMany({ time: { $lt: new Date(now - 7200000) } });
  const code = randomBytes(32).toString("hex");
  const user = await col.findOneAndUpdate(
    {
      email,
      ...(verify ? {} : { role: "member" as const }),
      $or: [
        { lastAccountMail: { $exists: false } },
        { lastAccountMail: { $lt: new Date(now - 90000) } },
      ],
    },
    {
      $set: {
        lastAccountMail: new Date(),
        challenge: {
          hash: digest(code),
          email,
          purpose: verify ? "verify" : "reset",
          expires: new Date(now + 900000),
        },
      },
    },
  );
  if (user) {
    const link =
      "https://www.frogoday.com/recover#" +
      (verify ? "verify" : "reset") +
      "=" +
      code;
    const subject = verify
      ? "Verify your FrogoDay email"
      : "Reset your FrogoDay password";
    const result = await sendMail({
      to: email,
      subject,
      text: subject + " within 15 minutes. " + link,
      html:
        '<p><a href="' +
        link +
        '">' +
        subject +
        "</a></p><p>This link expires in 15 minutes. Ignore it if you did not request it.</p>",
    });
    if (!result.ok && verify)
      return json(503, { error: "Email unavailable. Try again later." }, event);
  }
  return json(200, { ok: true }, event);
}
