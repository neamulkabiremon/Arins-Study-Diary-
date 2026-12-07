import { ObjectId, users } from "./mongo.js";
import type { UserDoc, UserRole } from "./types.js";

export type PartnerSummary = {
  id: string;
  role: UserRole;
  email: string;
  displayName: string;
  avatarDataUrl?: string | null;
};

export function displayNameFor(doc: {
  displayName?: string | null;
  role: UserRole;
}): string {
  if (doc.displayName?.trim()) return doc.displayName.trim();
  if (doc.role === "arin") return "Arin Mahi";
  if (doc.role === "emon") return "Emon";
  return "Friend";
}

function toSummary(doc: UserDoc): PartnerSummary {
  return {
    id: String(doc._id),
    role: doc.role,
    email: doc.email,
    displayName: displayNameFor(doc),
    avatarDataUrl: doc.avatarDataUrl ?? null,
  };
}

/**
 * Resolve the caller's duo partner.
 * Prefer reciprocal partnerId; legacy arin/emon fall back to the other role.
 */
export async function getPartnerDoc(
  userId: string,
  role?: UserRole,
): Promise<UserDoc | null> {
  const col = await users();
  const me = await col.findOne({ _id: new ObjectId(userId) });
  if (!me) return null;

  if (me.partnerId) {
    try {
      const partner = await col.findOne({ _id: new ObjectId(me.partnerId) });
      if (!partner) return null;
      // Prefer reciprocal link; allow one-way briefly during pairing race.
      if (partner.partnerId && partner.partnerId !== userId) return null;
      return partner;
    } catch {
      return null;
    }
  }

  const myRole = role ?? me.role;
  if (myRole === "arin" || myRole === "emon") {
    const other = myRole === "arin" ? "emon" : "arin";
    return col.findOne({ role: other });
  }
  return null;
}

export async function getPartner(
  userId: string,
  role?: UserRole,
): Promise<PartnerSummary | null> {
  const doc = await getPartnerDoc(userId, role);
  return doc ? toSummary(doc) : null;
}

/** Duo ids for scoping notes/photos/timeline: [me, partner?] */
export async function duoOwnerIds(
  userId: string,
  role?: UserRole,
): Promise<string[]> {
  const partner = await getPartner(userId, role);
  return partner ? [userId, partner.id] : [userId];
}

export async function partnerEmailFor(
  userId: string,
  role?: UserRole,
): Promise<{ email: string; name: string } | null> {
  const partner = await getPartner(userId, role);
  if (!partner?.email) return null;
  return { email: partner.email, name: partner.displayName };
}
