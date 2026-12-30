import type { UserDoc, UserFeatureFlags } from "./types.js";

export const DEFAULT_FEATURE_FLAGS: UserFeatureFlags = {
  money: true,
  rewards: true,
  diary: true,
  interview: false,
  french: false,
  hsc: true,
  awsExam: false,
};

export function resolveFeatureFlags(
  flags?: Partial<UserFeatureFlags> | null,
): UserFeatureFlags {
  return {
    interview: flags?.interview ?? false,
    french: flags?.french ?? false,
    hsc: flags?.hsc ?? true,
    awsExam: flags?.awsExam ?? false,
    money: flags?.money ?? DEFAULT_FEATURE_FLAGS.money,
    rewards: flags?.rewards ?? DEFAULT_FEATURE_FLAGS.rewards,
    diary: flags?.diary ?? DEFAULT_FEATURE_FLAGS.diary,
  };
}

export function flagsFromUser(user: Pick<UserDoc, "featureFlags"> & Partial<Pick<UserDoc,"role">>): UserFeatureFlags {
  const duo = user.role === "arin" || user.role === "emon";
  return resolveFeatureFlags({french:duo,interview:duo,awsExam:duo,...user.featureFlags});
}
