import mongoose from "mongoose";

// A transport business / fleet. An owner can run several.
const TransportSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true },
    address: { type: String, default: "" },
    gstNo: { type: String, default: "" },
    phone: { type: String, default: "" },
    active: { type: Boolean, default: true },
    // Tanker fuel average (km per litre of diesel). Drives the per-shipment oil given to drivers.
    tankerAvg: { type: Number, default: 4.5 },
    // Diesel price (₹ per litre) — turns the diesel given to drivers into a real cost for spend/profit.
    dieselPrice: { type: Number, default: 0 },
    // Meal allowance — a flat amount (₹) the owner gives the driver per TRIP (shipment) for food/team
    // etc., on top of diesel & salary. Default applied per shipment; editable per trip.
    mealAllowancePerTrip: { type: Number, default: 0 },
    // Timestamp of the last successful manual sync — powers the "Since last sync" option so a sync
    // only pulls what arrived after the previous one.
    lastSyncAt: { type: Date, default: null },

    // ---- Subscription / access control (managed by the platform admin) ----
    // plan: "starter" (the free 10-day trial) or "premium" (paid, 20 days). subEndAt is the access
    // expiry; blocked is a manual admin override. Trial starts at signup → subEndAt defaults to
    // createdAt + starterDays (see computeSubscription; older transports fall back to that too).
    plan: { type: String, enum: ["starter", "premium"], default: "starter" },
    subStartAt: { type: Date, default: () => new Date() },
    subEndAt: { type: Date, default: null },
    blocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Lazily start the free trial for a transport that predates subscriptions (no subEndAt yet): the
// clock begins the FIRST time it's accessed after this feature ships, so existing transporters get a
// fresh trial instead of being instantly "expired". Persists the fields, then returns the live state.
export async function ensureSubscription(doc, starterDays = 10) {
  if (!doc.subEndAt) {
    const now = new Date();
    doc.subStartAt = now;
    doc.subEndAt = new Date(now.getTime() + starterDays * 86400000);
    if (!doc.plan) doc.plan = "starter";
    try { await doc.save(); } catch { /* best-effort backfill */ }
  }
  return computeSubscription(doc, starterDays);
}

// Derive the live subscription state for a transport. `starterDays` is the trial length used only as
// a fallback for transports whose subEndAt was never set (i.e. created before subscriptions existed).
export function computeSubscription(o, starterDays = 10) {
  const DAY = 86400000;
  const created = o.createdAt ? new Date(o.createdAt) : new Date();
  const start = o.subStartAt ? new Date(o.subStartAt) : created;
  const end = o.subEndAt ? new Date(o.subEndAt) : new Date(created.getTime() + starterDays * DAY);
  const endMs = end.getTime();
  const now = Date.now();
  const blocked = !!o.blocked;
  const expired = now > endMs;
  return {
    plan: o.plan || "starter",
    startAt: start,
    endAt: end,
    blocked,
    expired,
    active: !blocked && !expired,
    daysLeft: Math.max(0, Math.ceil((endMs - now) / DAY)),
  };
}

export function toTransport(doc) {
  const o = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(o._id),
    ownerId: String(o.ownerId),
    name: o.name,
    address: o.address || "",
    gstNo: o.gstNo || "",
    phone: o.phone || "",
    active: o.active !== false,
    tankerAvg: o.tankerAvg || 4.5,
    dieselPrice: o.dieselPrice || 0,
    mealAllowancePerTrip: o.mealAllowancePerTrip || 0,
    lastSyncAt: o.lastSyncAt || null,
    createdAt: o.createdAt,
    subscription: computeSubscription(o),
  };
}

export const Transport = mongoose.models.Transport || mongoose.model("Transport", TransportSchema);
