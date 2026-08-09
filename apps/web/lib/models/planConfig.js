import mongoose from "mongoose";

// Global subscription plan settings (a singleton the admin edits). Prices in INR.
//   Starter = the free trial (10 days). Premium = paid (20 days, ₹1000).
const PlanConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true }, // singleton guard
    starterDays: { type: Number, default: 10 },
    premiumDays: { type: Number, default: 20 },
    premiumPrice: { type: Number, default: 1000 }, // ₹
    contactPhone: { type: String, default: "8630374591" }, // shown on the pay screen
  },
  { timestamps: true }
);

export function toPlanConfig(o) {
  const d = o?.toObject ? o.toObject() : o || {};
  return {
    starterDays: d.starterDays ?? 10,
    premiumDays: d.premiumDays ?? 20,
    premiumPrice: d.premiumPrice ?? 1000,
    contactPhone: d.contactPhone || "8630374591",
  };
}

export const PlanConfig = mongoose.models.PlanConfig || mongoose.model("PlanConfig", PlanConfigSchema);

// Fetch the singleton (creating it with defaults on first use).
export async function getPlanConfig() {
  let cfg = await PlanConfig.findOne({ key: "default" });
  if (!cfg) cfg = await PlanConfig.create({ key: "default" });
  return cfg;
}
