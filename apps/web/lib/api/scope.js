import { NextResponse } from "next/server";
import { requireAuth, canAccessTransport } from "@/lib/auth/session";
import { Transport, ensureSubscription } from "@/lib/models";

export function unauth(msg = "Unauthorized") {
  return NextResponse.json({ error: msg }, { status: 401 });
}
export function forbidden(msg = "Forbidden") {
  return NextResponse.json({ error: msg }, { status: 403 });
}
// 402 Payment Required — the transport's trial/subscription has ended (or admin blocked it). The web
// layout & mobile shell also gate on this client-side; this stops direct API calls from a blocked owner.
export function paymentRequired(sub) {
  return NextResponse.json({ error: "subscription_expired", subscription: sub }, { status: 402 });
}

// True for roles whose access is gated by the transport's subscription. Drivers keep working so they
// can still log trips/meter readings; admins are never gated.
const GATED_ROLES = ["owner", "manager"];

// Load a transport's live subscription state (blocked / expired) for the access gate. Lazily starts
// the trial for legacy transports so they aren't instantly "expired" on first access after rollout.
async function transportSubscription(transportId) {
  const t = await Transport.findById(transportId).select("plan subStartAt subEndAt blocked createdAt");
  return t ? await ensureSubscription(t) : null;
}

// Resolve the caller + which transport they're acting on.
// owner: must pass a transportId they own. manager/driver: pinned to their transport.
// Returns { identity, transportId, ownerId } or a NextResponse error.
export async function resolveScope(request, { roles, transportId }) {
  const identity = await requireAuth(request, { roles });
  if (!identity) return { error: unauth() };

  let tid;
  if (identity.role === "owner") {
    if (!transportId) return { error: NextResponse.json({ error: "transportId required" }, { status: 400 }) };
    const ok = await canAccessTransport(identity, transportId);
    if (!ok) return { error: forbidden("Not your transport") };
    tid = String(transportId);
  } else {
    // manager / driver
    if (!identity.transportId) return { error: forbidden("No transport assigned") };
    tid = identity.transportId;
  }

  // Subscription gate: block owner/manager once the trial/subscription ends (drivers stay working).
  if (GATED_ROLES.includes(identity.role)) {
    const sub = await transportSubscription(tid);
    if (sub && !sub.active) return { error: paymentRequired(sub) };
  }

  return { identity, transportId: tid, ownerId: identity.role === "owner" ? identity.userId : identity.ownerId };
}
