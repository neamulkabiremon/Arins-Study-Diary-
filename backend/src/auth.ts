import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { bearerToken } from "./http.js";
import { flagsFromUser } from "./feature-flags.js";
import { ObjectId, users } from "./mongo.js";
import { displayNameFor, getPartner } from "./partner.js";
import type { UserFeatureFlags, UserRole } from "./types.js";

export interface AuthUser {
  id: string;
  role: UserRole;
  email: string;
  displayName: string;
  avatarDataUrl?: string | null;
  features: UserFeatureFlags;
  partnerId?: string | null;
  partner?: {
    id: string;
    role: UserRole;
    displayName: string;
    avatarDataUrl?: string | null;
  } | null;
}

function jwtSecret() {
  const secret = process.env.APP_JWT_SECRET;
  if (!secret || secret.startsWith("change-me")) {
    throw new Error("APP_JWT_SECRET is not configured");
  }
  return new TextEncoder().encode(secret);
}

function isAllowedRole(role: unknown): role is UserRole {
  return role === "arin" || role === "emon" || role === "member";
}

let seedPromise: Promise<void> | null = null;

/** Seed arin/emon once per cold start — not on every login. */
export async function ensureInviteUsers() {
  if (!seedPromise) {
    seedPromise = seedInviteUsers().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

async function seedInviteUsers() {
  const col = await users();
  const seeds: Array<{
    email: string;
    password: string;
    role: "arin" | "emon";
    displayName: string;
  }> = [
    {
      email: (process.env.ARIN_EMAIL || "arin@example.com").toLowerCase(),
      password: process.env.ARIN_PASSWORD || "change-me-arin",
      role: "arin",
      displayName: "Arin Mahi",
    },
    {
      email: (process.env.EMON_EMAIL || "emon@example.com").toLowerCase(),
      password: process.env.EMON_PASSWORD || "change-me-emon",
      role: "emon",
      displayName: "Emon",
    },
  ];

  for (const seed of seeds) {
    const existing = await col.findOne({ role: seed.role });
    if (!existing) {
      const passwordHash = await bcrypt.hash(seed.password, 10);
      await col.insertOne({
        email: seed.email,
        role: seed.role,
        displayName: seed.displayName,
        passwordHash,
        createdAt: new Date(),
      });
      continue;
    }

    const emailChanged = existing.email !== seed.email;
    const passwordOk = await bcrypt.compare(seed.password, existing.passwordHash);
    const nameChanged = existing.displayName !== seed.displayName;
    if (!emailChanged && passwordOk && !nameChanged) continue;

    const passwordHash = passwordOk
      ? existing.passwordHash
      : await bcrypt.hash(seed.password, 10);
    await col.updateOne(
      { _id: existing._id },
      {
        $set: {
          email: seed.email,
          displayName: seed.displayName,
          passwordHash,
        },
      },
    );
  }
}

export async function issueToken(doc: {
  sessionVersion?:number;
  _id?: { toString(): string };
  role: UserRole;
  email: string;
  displayName?: string;
  avatarDataUrl?: string | null;
  featureFlags?: Partial<UserFeatureFlags> | null;
  partnerId?: string | null;
}): Promise<{ token: string; user: AuthUser }> {
  const id = String(doc._id);
  const token = await new SignJWT({
    version:doc.sessionVersion??0,
    role: doc.role,
    email: doc.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(jwtSecret());

  const partner = await getPartner(id, doc.role);

  return {
    token,
    user: {
      id,
      role: doc.role,
      email: doc.email,
      displayName: displayNameFor(doc),
      avatarDataUrl: doc.avatarDataUrl ?? null,
      features: flagsFromUser(doc),
      partnerId: doc.partnerId ?? partner?.id ?? null,
      partner: partner
        ? {
            id: partner.id,
            role: partner.role,
            displayName: partner.displayName,
            avatarDataUrl: partner.avatarDataUrl ?? null,
          }
        : null,
    },
  };
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<{ token: string; user: AuthUser }> {
  await ensureInviteUsers();
  const col = await users();
  const doc = await col.findOne({ email: email.toLowerCase().trim() });
  if (!doc) {
    throw Object.assign(new Error("Invalid email or password"), {
      statusCode: 401,
    });
  }
  const ok = await bcrypt.compare(password, doc.passwordHash);
  if (!ok) {
    throw Object.assign(new Error("Invalid email or password"), {
      statusCode: 401,
    });
  }
  return issueToken(doc);
}

export async function signupWithPassword(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<{ token: string; user: AuthUser }> {
  await ensureInviteUsers();
  const email = input.email.toLowerCase().trim();
  const displayName = input.displayName.trim().slice(0, 60);
  const password = input.password;

  const reserved = new Set(
    [
      process.env.ARIN_EMAIL,
      process.env.EMON_EMAIL,
      "arin@example.com",
      "emon@example.com",
    ]
      .filter(Boolean)
      .map((e) => String(e).toLowerCase()),
  );
  if (reserved.has(email)) {
    throw Object.assign(
      new Error("That email is reserved. Sign in instead."),
      { statusCode: 409 },
    );
  }

  const col = await users();
  const existing = await col.findOne({ email });
  if (existing) {
    throw Object.assign(new Error("An account with that email already exists."), {
      statusCode: 409,
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await col.insertOne({
    email,
    role: "member",
    displayName: displayName || email.split("@")[0] || "Friend",
    passwordHash,
    partnerId: null,
    createdAt: new Date(),
    // Soft start: diary on; couple rewards/money stay for legacy duo for now.
    featureFlags: { diary: true, rewards: false, money: false },
  });

  const doc = await col.findOne({ _id: result.insertedId });
  if (!doc) {
    throw Object.assign(new Error("Could not create account"), {
      statusCode: 500,
    });
  }
  return issueToken(doc);
}

export async function requireUser(
  event: APIGatewayProxyEventV2,
): Promise<AuthUser> {
  const token = bearerToken(event);
  if (!token) {
    throw Object.assign(new Error("Unauthorized"), { statusCode: 401 });
  }
  try {
    const { payload } = await jwtVerify(token, jwtSecret());
    const id = typeof payload.sub === "string" ? payload.sub : null;
    if (!id) throw new Error("bad token");

    const col = await users();
    const doc = await col.findOne({ _id: new ObjectId(id) });
    if (!doc || (payload.version??0)!==(doc.sessionVersion??0) || !isAllowedRole(doc.role)) {
      throw new Error("bad token");
    }

    const partner = await getPartner(id, doc.role);
    return {
      id,
      role: doc.role,
      email: doc.email,
      displayName: displayNameFor(doc),
      avatarDataUrl: doc.avatarDataUrl ?? null,
      features: flagsFromUser(doc),
      partnerId: doc.partnerId ?? partner?.id ?? null,
      partner: partner
        ? {
            id: partner.id,
            role: partner.role,
            displayName: partner.displayName,
            avatarDataUrl: partner.avatarDataUrl ?? null,
          }
        : null,
    };
  } catch {
    throw Object.assign(new Error("Unauthorized"), { statusCode: 401 });
  }
}

export async function requireRole(
  event: APIGatewayProxyEventV2,
  role: UserRole,
): Promise<AuthUser> {
  const user = await requireUser(event);
  if (user.role !== role) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }
  return user;
}
