import fs from "fs/promises";
import path from "path";
import { dbConnect } from "@/lib/mongoose";
import { Upload, Pump, Load, RtkmRequest } from "@/lib/models";
import { resolveScope } from "@/lib/api/scope";
import { extractText } from "@/lib/pdf/extract";
import { parseInvoice, parseShortage } from "@/lib/pdf/parsers";
import { sha256 } from "@/lib/crypto";
import { notifyAdmins } from "@/lib/services/notifications";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

// Look up RTKM for a pump code: prefer master pump data, fall back to this transport's prior loads.
export async function lookupRtkm(transportId, cmsCode) {
  const code = String(cmsCode || "").trim();
  if (!code) return null;
  const pump = await Pump.findOne({ cmsCode: code, status: { $ne: "rejected" } }).select("rtkm");
  if (pump?.rtkm) return pump.rtkm;
  const prior = await Load.findOne({ transportId, cmsCode: code, rtkm: { $gt: 0 } }).sort({ createdAt: -1 }).select("rtkm");
  return prior?.rtkm || null;
}

// Build a { cmsCode -> { rtkm, roName } } map for a set of pump codes (one DB round-trip).
// Used to fill in pump name + RTKM on freight-statement rows, which only carry the customer code.
export async function lookupPumps(transportId, codes) {
  const clean = [...new Set((codes || []).map((c) => String(c || "").trim()).filter(Boolean))];
  const out = {};
  if (!clean.length) return out;
  const pumps = await Pump.find({ cmsCode: { $in: clean }, status: { $ne: "rejected" } }).select("cmsCode roName rtkm");
  pumps.forEach((p) => { out[p.cmsCode] = { rtkm: p.rtkm || 0, roName: p.roName || "" }; });
  // Fall back to this transport's prior loads for any code not in master data.
  const missing = clean.filter((c) => !out[c]);
  if (missing.length) {
    const prior = await Load.find({ transportId, cmsCode: { $in: missing } }).sort({ createdAt: -1 }).select("cmsCode roName rtkm");
    prior.forEach((l) => { if (!out[l.cmsCode]) out[l.cmsCode] = { rtkm: l.rtkm || 0, roName: l.roName || "" }; });
  }
  return out;
}

// Keep master pump RTKM in sync with what the PDFs report:
//  - master has no RTKM yet  -> set it (auto-fill).
//  - master RTKM differs     -> raise a pending change request for an admin to approve.
// `rows` = [{ cmsCode, rtkm, invoiceNumber }]. Best-effort; never throws into the caller.
// For now every transporter loads from Kanpur Nayara, so all master reconciliation is anchored to
// that depot: a code in several depots resolves to the Kanpur-Nayara pump (instead of being skipped),
// and a code missing from the master raises a NEW-PUMP approval to add it under Kanpur Nayara.
// So the admin approvals list carries BOTH "change RTKM" and "add new pump" items.
// (Proper multi-depot keying comes later — see the depot feature.)
const DEFAULT_DEPOT = "kanpur-nayara";

// Only a FULL single-load trip (≥ 20,000 L) has a reliable RTKM = distance to that one pump. A
// partial load (5k/10k/15k) is usually one drop of a multi-pump shipment, where the depot varies the
// RTKM per drop → it won't match the master, so we ignore it for reconciliation (no auto-fill, no
// approval). Gating on the row's own quantity avoids relying on shipment grouping, which is fragile
// across multiple PDFs. `qtyL` is passed by the caller (max of loaded/delivered litres).
const FULL_LOAD_L = 20000;

export async function reconcileRtkm({ transportId, ownerId, source, rows }) {
  try {
    const clean = (rows || []).filter((r) => r.cmsCode && Number(r.rtkm) > 0 && Number(r.qtyL || 0) >= FULL_LOAD_L);
    if (!clean.length) return;
    const codes = [...new Set(clean.map((r) => String(r.cmsCode).trim()))];
    const pumps = await Pump.find({ cmsCode: { $in: codes }, status: { $ne: "rejected" } });
    // Resolve each code to ONE master pump, preferring the Kanpur-Nayara depot when a code exists in
    // several depots — so ambiguous codes reconcile instead of being dropped.
    const byCode = new Map();
    pumps.forEach((p) => {
      const cur = byCode.get(p.cmsCode);
      if (!cur || (p.depot === DEFAULT_DEPOT && cur.depot !== DEFAULT_DEPOT)) byCode.set(p.cmsCode, p);
    });
    const seen = new Set();
    for (const r of clean) {
      const code = String(r.cmsCode).trim();
      if (seen.has(code)) continue; // one decision per pump per upload
      seen.add(code);
      const proposed = Math.round(Number(r.rtkm));
      const pump = byCode.get(code);
      if (!pump) {
        // Not in the master at all → raise a NEW-PUMP approval (admin adds it under Kanpur Nayara).
        const dup = await RtkmRequest.findOne({ cmsCode: code, pumpId: null, status: "pending" });
        if (!dup) {
          const created = await RtkmRequest.create({
            pumpId: null, depot: DEFAULT_DEPOT, cmsCode: code, roName: r.roName || code,
            currentRtkm: 0, proposedRtkm: proposed, source: source || "",
            invoiceNumber: r.invoiceNumber || "", transportId, ownerId, status: "pending",
          });
          await notifyAdmins({
            type: "approval", title: "New pump — RTKM approval needed",
            body: `${r.roName || code} (${code}): add ${proposed} km`,
            link: "/admin/approvals", dedupeKey: `rtkm-${created._id}`,
          });
        }
        continue;
      }
      const current = Math.round(pump.rtkm || 0);
      if (!current) {
        pump.rtkm = proposed;
        await pump.save();
      } else if (current !== proposed) {
        const dup = await RtkmRequest.findOne({ pumpId: pump._id, proposedRtkm: proposed, status: "pending" });
        if (!dup) {
          const created = await RtkmRequest.create({
            pumpId: pump._id, cmsCode: code, roName: pump.roName || "",
            currentRtkm: current, proposedRtkm: proposed, source: source || "",
            invoiceNumber: r.invoiceNumber || "", transportId, ownerId, status: "pending",
          });
          // Alert the admin (in-app bell + OS push) — they approve RTKM changes.
          await notifyAdmins({
            type: "approval",
            title: "RTKM approval needed",
            body: `${pump.roName || code} (${code}): ${current} → ${proposed} km`,
            link: "/admin/approvals",
            dedupeKey: `rtkm-${created._id}`,
          });
        }
      }
    }
  } catch { /* best-effort */ }
}

// Parse a PDF buffer (extract text) and store an Upload doc. Shared by file upload + Gmail import.
// The PDF itself is NOT persisted — we parse it in memory and keep only the extracted data, so
// the app runs on read-only/serverless filesystems (Vercel) with no blob storage.
// Returns { upload, parsed, textPreview }.
export async function storeAndParse({ scope, kind, buffer, filename, source = "upload" }) {
  const text = await extractText(buffer);
  const parsed = kind === "invoice" ? parseInvoice(text) : parseShortage(text);

  await dbConnect();
  const hash = sha256(buffer);
  const prior = await Upload.findOne({ transportId: scope.transportId, hash }).select("createdAt");

  // Auto-fill RTKM from master pump / old load data so the user doesn't type it.
  if (kind === "invoice" && parsed.fields?.pumpCode && !parsed.fields.rtkm) {
    const rtkm = await lookupRtkm(scope.transportId, parsed.fields.pumpCode);
    if (rtkm) parsed.fields.rtkm = rtkm;
  }

  const upload = await Upload.create({
    ownerId: scope.ownerId,
    transportId: scope.transportId,
    kind,
    company: parsed.company || "",
    hash,
    filename: filename || "upload.pdf",
    path: "", // PDF not stored (parsed in memory)
    parsedJson: parsed.fields,
    status: parsed.confidence === "high" ? "parsed" : "needs_review",
    source,
    uploadedBy: scope.identity.userId,
  });
  return { upload, parsed, textPreview: (text || "").slice(0, 600), duplicate: !!prior, firstSeenAt: prior?.createdAt || null };
}

// Multipart file-upload entry point.
export async function ingestPdf(request, kind) {
  const form = await request.formData();
  const file = form.get("file");
  const transportId = form.get("transportId");

  const scope = await resolveScope(request, { roles: ["owner", "manager", "driver"], transportId });
  if (scope.error) return { error: scope.error };
  if (!file || typeof file === "string") return { errorMsg: "No file uploaded" };

  const buffer = Buffer.from(await file.arrayBuffer());
  const r = await storeAndParse({ scope, kind, buffer, filename: file.name, source: "upload" });
  return { scope, ...r };
}
