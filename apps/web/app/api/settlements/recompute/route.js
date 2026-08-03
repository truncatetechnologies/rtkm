import { NextResponse } from "next/server";
import { resolveScope } from "@/lib/api/scope";
import { recomputeSettlements } from "@/lib/services/ledger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/settlements/recompute { transportId }
// Replays every saved bank advice against current loads — heals already-settled rows after a
// freight correction, without re-uploading the payment PDFs.
export async function POST(request) {
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(request, { roles: ["owner", "manager"], transportId: b.transportId });
  if (scope.error) return scope.error;
  try {
    const r = await recomputeSettlements(scope);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 502 });
  }
}
