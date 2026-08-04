import { dbConnect } from "@/lib/mongoose";
import { GmailConnection } from "@/lib/models";
import { listMessageIds, getMessagePdfParts, getAttachment } from "@/lib/google/gmail";
import { cleanSender, buildQuery, autoFileBuffer, tallyResults, DEFAULT_SENDERS, getConnToken } from "@/lib/services/gmailImport";
import { syncDeliveryConfirmations } from "@/lib/services/deliveryConfirmation";
import { syncGateIns } from "@/lib/services/gateIn";
import { syncDocExpiry } from "@/lib/services/vehicleAlert";

// One manual "Sync" the owner can hit from any page when data looks missing.
// Deliberately only a few obvious periods — not a date-range builder.
export const SYNC_PERIODS = [
  { key: "today", label: "Today", days: 1 },
  { key: "week", label: "This week", days: 7 },
  { key: "month", label: "This month", days: 30 },
];
export function daysForPeriod(key) {
  return (SYNC_PERIODS.find((p) => p.key === key) || SYNC_PERIODS[1]).days;
}

// Which syncs each page actually needs, so a page only pulls what it shows.
export const PAGE_KINDS = {
  overview: ["gmail", "deliveries", "gateIn", "docExpiry"],
  loads: ["gmail"],
  ledger: ["gmail"],
  uploads: ["gmail"],
  fastag: ["gmail"],
  shortages: ["gmail", "deliveries"],
  gatein: ["gateIn"],
  alerts: ["docExpiry"],
};
export const ALL_KINDS = ["gmail", "deliveries", "gateIn", "docExpiry"];

// Pull + auto-file every PDF attachment in the period (freight statements, invoices, bank advices,
// FASTag). Bounded by maxMessages so a manual sync can never hang the request.
async function gmailPdfSync({ scope, days, maxMessages = 40 }) {
  const conn = await GmailConnection.findOne({ transportId: scope.transportId });
  if (!conn?.refreshTokenEnc) return { skipped: true, reason: "Gmail not connected" };

  const token = await getConnToken(conn); // flags needsReauth if the token is dead
  // Target trusted senders (oil company + bank); fall back to the built-in defaults when none saved,
  // so a Nayara invoice is always matched instead of being lost in a broad all-PDF scan.
  let senders = (conn.senders || []).map(cleanSender).filter(Boolean);
  if (!senders.length) senders = DEFAULT_SENDERS;
  const ids = (await listMessageIds(token, buildQuery({ senders, days }))).slice(0, maxMessages);

  const results = [];
  for (const id of ids) {
    let parts = [];
    try { ({ parts } = await getMessagePdfParts(token, id)); } catch { continue; } // unreadable → skip
    for (const p of parts) {
      try {
        const buffer = await getAttachment(token, id, p.attachmentId);
        results.push(await autoFileBuffer({ scope, buffer, filename: p.filename }));
      } catch (e) {
        results.push({ status: "failed", filename: p.filename, error: String(e.message || e) });
      }
    }
  }
  const counts = tallyResults(results);
  return { scanned: ids.length, imported: counts.invoice + counts.freight + counts.payment + counts.fastag, counts };
}

// Run the requested syncs for a period. Every kind is best-effort — one failing never kills the rest.
export async function runSync({ scope, kinds = [], days = 7 }) {
  await dbConnect();
  const detail = {};
  const errors = {};
  const run = async (key, fn) => {
    try { detail[key] = await fn(); }
    catch (e) { errors[key] = String(e.message || e); }
  };

  if (kinds.includes("gmail")) await run("gmail", () => gmailPdfSync({ scope, days }));
  if (kinds.includes("deliveries")) await run("deliveries", () => syncDeliveryConfirmations({ scope, days }));
  if (kinds.includes("gateIn")) await run("gateIn", () => syncGateIns({ scope, days }));
  if (kinds.includes("docExpiry")) await run("docExpiry", () => syncDocExpiry({ scope, days }));

  const imported = detail.gmail?.imported || 0;
  const shortages = detail.deliveries?.shortagesCreated || 0;
  const gateIns = detail.gateIn?.created || 0;
  const alerts = detail.docExpiry?.created || 0;
  const total = imported + shortages + gateIns + alerts;

  const bits = [];
  if (imported) bits.push(`${imported} document${imported === 1 ? "" : "s"}`);
  if (shortages) bits.push(`${shortages} shortage${shortages === 1 ? "" : "s"}`);
  if (gateIns) bits.push(`${gateIns} gate-in${gateIns === 1 ? "" : "s"}`);
  if (alerts) bits.push(`${alerts} alert${alerts === 1 ? "" : "s"}`);

  const notConnected = detail.gmail?.skipped || detail.deliveries?.error;
  let message;
  if (errors.gmail && !total) {
    // The Gmail call threw (expired/revoked token, API error) — surface it instead of pretending
    // nothing matched. A stale refresh token is the usual culprit → reconnect fixes it.
    message = `Couldn’t read Gmail — ${errors.gmail}. Reconnect in Settings → Gmail if this keeps happening.`;
  } else if (notConnected && !total) {
    message = "Gmail isn’t connected — connect it to import automatically.";
  } else if (total) {
    message = `Added ${bits.join(", ")}.`;
  } else {
    // Nothing NEW imported — but say WHY when we did scan PDFs, so "nothing new" isn't a dead end.
    // (Common: Nayara "Digitally Signed Invoice" PDFs that pdf-parse can't read → "couldn't read".)
    const g = detail.gmail || {}, c = g.counts || {};
    const why = [];
    if (c.duplicates) why.push(`${c.duplicates} already imported`);
    if (c.unrecognised) why.push(`${c.unrecognised} couldn’t be read (upload manually)`);
    if (c.skipped) why.push(`${c.skipped} outside this period`);
    if (c.failed) why.push(`${c.failed} failed`);
    if (g.scanned && why.length) {
      message = `Scanned ${g.scanned} PDF${g.scanned === 1 ? "" : "s"} — ${why.join(", ")}. Nothing new to add.`;
    } else if (g.scanned) {
      message = `Scanned ${g.scanned} PDF${g.scanned === 1 ? "" : "s"} — nothing new to add.`;
    } else {
      // Zero PDFs matched: either the period is too narrow or the trusted-sender filter excluded them.
      message = "No new PDFs matched this period. Widen the period, or check Settings → Gmail → Trusted senders.";
    }
  }

  return { total, message, detail, errors: Object.keys(errors).length ? errors : undefined };
}
