import type { UserDoc, UserFeatureFlags } from "./types.js";

export const DEFAULT_FEATURE_FLAGS: UserFeatureFlags = {
  money: true,
  rewards: true,
  diary: true,
};

export function resolveFeatureFlags(
  flags?: Partial<UserFeatureFlags> | null,
): UserFeatureFlags {
  return {
    money: flags?.money ?? DEFAULT_FEATURE_FLAGS.money,
    rewards: flags?.rewards ?? DEFAULT_FEATURE_FLAGS.rewards,
    diary: flags?.diary ?? DEFAULT_FEATURE_FLAGS.diary,
  };
}

export function flagsFromUser(user: Pick<UserDoc, "featureFlags">): UserFeatureFlags {
  return resolveFeatureFlags(user.featureFlags);
}
