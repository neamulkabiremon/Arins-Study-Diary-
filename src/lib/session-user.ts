import type { ApiUser } from "@/lib/api";
import type { SessionUser } from "@/lib/session";

/** Normalize API user → session shape (incl. partner). */
export function toSessionUser(user: ApiUser): SessionUser {
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    displayName: user.displayName,
    avatarDataUrl: user.avatarDataUrl ?? null,
    features: user.features,
    partnerId: user.partnerId ?? user.partner?.id ?? null,
    partner: user.partner
      ? {
          id: user.partner.id,
          role: user.partner.role,
          displayName: user.partner.displayName,
          avatarDataUrl: user.partner.avatarDataUrl ?? null,
        }
      : null,
  };
}
