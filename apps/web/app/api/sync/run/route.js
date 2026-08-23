import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongoose";
import { Transport } from "@/lib/models";
import { resolveScope } from "@/lib/api/scope";
import { runSync, daysForPeriod, PAGE_KINDS, ALL_KINDS } from "@/lib/services/syncAll";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAY = 86400000;

// GET /api/sync/run?transportId=…  → { lastSyncAt } so the Sync control can show it on the button.
export async function GET(request) {
  const transportId = new URL(request.url).searchParams.get("transportId");
  const scope = await resolveScope(request, { roles: ["owner", "manager"], transportId });
  if (scope.error) return scope.error;
  await dbConnect();
  const tr = await Transport.findById(scope.transportId).select("lastSyncAt");
  return NextResponse.json({ lastSyncAt: tr?.lastSyncAt || null });
}

// POST /api/sync/run { transportId, page?, kinds?, period? }
// Manual "pull anything I'm missing" for a page. `page` picks the right kinds. `period` is
// today | week | month | last. "last" pulls only what arrived since the previous successful sync.
export async function POST(request) {
  const b = await request.json().catch(() => ({}));
  const scope = await resolveScope(request, { roles: ["owner", "manager"], transportId: b.transportId });
  if (scope.error) return scope.error;
  await dbConnect();

  const kinds = Array.isArray(b.kinds) && b.kinds.length
    ? b.kinds.filter((k) => ALL_KINDS.includes(k))
    : (PAGE_KINDS[b.page] || ALL_KINDS);

  const tr = await Transport.findById(scope.transportId).select("lastSyncAt");
  const prevSyncAt = tr?.lastSyncAt || null;
  // "last" = from the previous successful sync. Convert to whole days back (gmail/date filters are
  // day-granular); +1 day of overlap so nothing on the boundary is missed. Falls back to a week
  // when there's no previous sync yet.
  let days = daysForPeriod(b.period);
  if (b.period === "last") {
    days = prevSyncAt ? Math.max(1, Math.ceil((Date.now() - new Date(prevSyncAt).getTime()) / DAY) + 1) : 7;
  }

  try {
    const result = await runSync({ scope, kinds, days });
    // Stamp the sync time so the NEXT "since last sync" starts here. Best-effort.
    const now = new Date();
    try { await Transport.updateOne({ _id: scope.transportId }, { $set: { lastSyncAt: now } }); } catch { /* ignore */ }
    return NextResponse.json({ ok: true, period: b.period || "week", days, kinds, prevSyncAt, lastSyncAt: now, ...result });
  } catch (e) {
    return NextResponse.json({ error: String(e.message || e) }, { status: 502 });
  }
}
