import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongoose";
import { getPlanConfig, toPlanConfig } from "@/lib/models";
import { requireAuth } from "@/lib/auth/session";

// GET /api/admin/plan-config — current global plan settings (admin).
export async function GET(request) {
  const me = await requireAuth(request, { roles: ["admin"] });
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await dbConnect();
  const cfg = await getPlanConfig();
  return NextResponse.json({ planConfig: toPlanConfig(cfg) });
}

// PUT /api/admin/plan-config — update plan charge / days / contact phone (admin).
export async function PUT(request) {
  const me = await requireAuth(request, { roles: ["admin"] });
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await dbConnect();
  const b = await request.json().catch(() => ({}));
  const cfg = await getPlanConfig();
  if (b.starterDays != null && Number(b.starterDays) > 0) cfg.starterDays = Math.round(Number(b.starterDays));
  if (b.premiumDays != null && Number(b.premiumDays) > 0) cfg.premiumDays = Math.round(Number(b.premiumDays));
  if (b.premiumPrice != null && Number(b.premiumPrice) >= 0) cfg.premiumPrice = Math.round(Number(b.premiumPrice));
  if (b.contactPhone != null) cfg.contactPhone = String(b.contactPhone).trim();
  await cfg.save();
  return NextResponse.json({ planConfig: toPlanConfig(cfg) });
}
