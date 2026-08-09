import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongoose";
import { getPlanConfig, toPlanConfig } from "@/lib/models";
import { requireAuth } from "@/lib/auth/session";

// GET /api/plan-config — plan pricing + contact number for the pay screen. Any signed-in member
// (owner/manager/driver) can read it; it carries no private data. NOT gated by resolveScope so a
// blocked owner can still load the "pay to continue" screen.
export async function GET(request) {
  const me = await requireAuth(request, { roles: ["owner", "manager", "driver", "admin"] });
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  await dbConnect();
  const cfg = await getPlanConfig();
  return NextResponse.json({ planConfig: toPlanConfig(cfg) });
}
