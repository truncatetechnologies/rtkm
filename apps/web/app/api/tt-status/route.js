import { NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongoose";
import { Truck, Load, Transport } from "@/lib/models";
import { resolveScope } from "@/lib/api/scope";

export const dynamic = "force-dynamic";

const norm = (s) => String(s || "").replace(/\s/g, "").toUpperCase();

// GET /api/tt-status?transportId=&days=2
// Daily "which tankers are free to load" list for the WhatsApp status message.
// Auto-guess: a tanker with a delivery in the last `days` is treated as ON TRIP, else AVAILABLE.
// (The owner/manager can still flip any before sending.)
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const scope = await resolveScope(request, { roles: ["owner", "manager"], transportId: searchParams.get("transportId") });
  if (scope.error) return scope.error;
  await dbConnect();

  const days = Math.min(14, Math.max(1, parseInt(searchParams.get("days"), 10) || 2));
  const since = new Date(Date.now() - days * 86400000);

  const [trucks, transport, recent] = await Promise.all([
    Truck.find({ transportId: scope.transportId, active: true }).sort({ createdAt: 1 }).select("registrationNo name type"),
    Transport.findById(scope.transportId).select("name"),
    Load.find({ transportId: scope.transportId, loadDate: { $gte: since } }).select("vehicleNo loadDate"),
  ]);

  // Latest activity per vehicle → those seen within the window are "on trip".
  const onTrip = new Set(recent.map((l) => norm(l.vehicleNo)).filter(Boolean));

  const rows = trucks.map((t) => ({
    id: String(t._id),
    registrationNo: t.registrationNo || "",
    name: t.name || "",
    type: t.type || "tanker",
    status: onTrip.has(norm(t.registrationNo)) ? "on_trip" : "available",
  }));

  return NextResponse.json({ rows, transportName: transport?.name || "", days });
}
