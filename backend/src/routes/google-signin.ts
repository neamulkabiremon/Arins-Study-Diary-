import { createRemoteJWKSet, jwtVerify } from "jose";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { json, parseJsonBody } from "../http.js";
import { users, ObjectId } from "../mongo.js";
import { requireUser, issueToken, ensureInviteUsers } from "../auth.js";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export async function googleSignin(event: APIGatewayProxyEventV2) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (event.requestContext.http.method === "GET")
    return json(200, { clientId: clientId || null }, event);
  if (!clientId)
    return json(503, { error: "Google sign-in is unavailable." }, event);
  const { credential, mode } = z
    .object({
      credential: z.string().max(10000),
      mode: z.enum(["login", "signup", "link"]),
    })
    .parse(parseJsonBody(event));
  const verified = await jwtVerify(credential, keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "sub", "iat"],
    maxTokenAge: "10m",
  }).catch(() => null);
  const profile = verified?.payload;
  if (
    !profile?.sub ||
    profile.email_verified !== true ||
    typeof profile.email !== "string"
  )
    return json(401, { error: "Choose a verified Google account." }, event);
  const email = profile.email.toLowerCase();
  const col = await users();
  if (mode === "link") {
    const me = await requireUser(event);
    if (me.role !== "member" || me.email !== email)
      return json(
        403,
        { error: "Choose the Google account with your member email." },
        event,
      );
    const linked = await col.updateOne(
      { _id: new ObjectId(me.id), email, googleSubject: { $exists: false } },
      { $set: { googleSubject: profile.sub, verifiedEmail: email } },
    );
    return linked.modifiedCount
      ? json(200, { linked: true }, event)
      : json(409, { error: "Already linked." }, event);
  }
  const existing = await col.findOne({
    googleSubject: profile.sub,
    role: "member",
  });
  if (existing && existing.email === email)
    return json(200, await issueToken(existing), event);
  if (existing || mode === "login" || (await col.findOne({ email })))
    return json(
      409,
      {
        error:
          "Create an account first, or sign in with your password and link Google under More.",
      },
      event,
    );
  await ensureInviteUsers();
  if (
    [process.env.ARIN_EMAIL, process.env.EMON_EMAIL].some(
      (e) => e?.toLowerCase() === email,
    ) ||
    (await col.findOne({ email }))
  )
    return json(409, { error: "Sign in with your password." }, event);
  const doc = {
    _id: new ObjectId(),
    role: "member" as const,
    email,
    verifiedEmail: email,
    googleSubject: profile.sub,
    displayName: String(profile.name || email.split("@")[0]).slice(0, 60),
    createdAt: new Date(),
    passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
    partnerId: null,
    featureFlags: { diary: true, rewards: false, money: false },
  };
  await col.insertOne(doc);
  return json(201, await issueToken(doc), event);
}
