// Loyalty module public boundary (TRD §3).
export {
  STAMP_COOLDOWN_MS,
  aggregateRewardStats,
  applyStampInTx,
  ensureLoyaltyResumeHookRegistered,
  findActiveCampaign,
  getActiveCampaignRules,
  getCustomerLoyaltySnapshot,
  listActiveEnrollmentsByCustomerIds,
  redeemRewardInTx,
  reverseStampAndRedemptionInTx,
  syncLoyaltyIndexes,
  updateCampaignRules,
  type ApplyStampResult,
  type CampaignRecord,
  type CampaignRules,
  type EnrollmentRecord,
  type LoyaltySnapshot,
  type ProgressView,
  type RewardRecord,
  type UsableRewardView,
} from "./service";
export { campaignSettingsSchema, type CampaignSettingsInput } from "./schema";
