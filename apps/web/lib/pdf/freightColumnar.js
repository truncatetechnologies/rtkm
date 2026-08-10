// Coordinate-based ("columnar") reader for the Statement of Freight.
//
// Instead of running regexes over pdf-parse's flattened text (which can misalign a row's RTKM/amount
// with a NEIGHBOURING row — a finance-critical bug), this reads each text item WITH its x/y position,
// groups items into rows by y, and maps each cell to a column by matching the header's x. A value is
// therefore only ever read from the cell physically under its own column, in its own row.
//
// Uses pdf-parse's built-in pdf.js via the `pagerender` hook — no extra dependency. Returns an array
// of row objects (same shape parseFreightStatement produces) or null when the PDF has no positioned
// text / no recognisable header, so the caller can fall back to the regex parser.

const num = (s) => Number(String(s || "").replace(/,/g, "").trim()) || 0;
const int = (s) => parseInt(String(s || "0").replace(/,/g, ""), 10) || 0;

// Map a header label to the field we want. Order matters for the two duplicate "Delivery" columns.
function fieldForHeader(label, seen) {
  const l = label.toLowerCase();
  if (/sales\s*inv/.test(l)) return "salesInvNo";
  if (l === "invoice") return "invoiceDate";
  if (/shipment/.test(l)) return "shipmentNo";
  if (/supply/.test(l)) return "supplyLocation";
  if (/customer/.test(l)) return "customerCode";
  if (/product/.test(l)) return "product";
  if (/vehicle/.test(l)) return "vehicle";
  if (l === "sale" || /sale\s*qty/.test(l)) return "saleQtyKL";
  if (/shortage/.test(l)) return "shortageKL";
  if (/rtkm/.test(l)) return "rtkm";
  if (/freight/.test(l)) return "freightRate";
  if (/amount/.test(l)) return "freightAmount";
  if (/delivery/.test(l)) return seen.has("deliveryDoc") ? "deliveryQtyKL" : "deliveryDoc"; // 1st=doc, 2nd=qty
  return null; // Sr, LR, etc. — ignored
}

function extractPageRows(items) {
  if (!items.length) return [];
  // Group items into rows by y (tolerance 3px), cells left→right.
  const rows = [];
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  for (const it of items) {
    let r = rows.find((r) => Math.abs(r.y - it.y) <= 3);
    if (!r) { r = { y: it.y, cells: [] }; rows.push(r); }
    r.cells.push(it);
  }
  rows.forEach((r) => r.cells.sort((a, b) => a.x - b.x));

  // Header row = the one carrying these labels.
  const header = rows.find((r) => {
    const j = r.cells.map((c) => c.s).join(" ");
    return /sales\s*inv/i.test(j) && /rtkm/i.test(j) && /amount/i.test(j);
  });
  if (!header) return [];

  // Column anchors: each header cell → { x, field }. Duplicate "Delivery" handled by order.
  const seen = new Set();
  const cols = header.cells.map((c) => {
    const field = fieldForHeader(c.s.trim(), seen);
    if (field) seen.add(field);
    return { x: c.x, field };
  });
  const nearest = (x) => cols.reduce((best, c) => (Math.abs(c.x - x) < Math.abs(best.x - x) ? c : best));

  const out = [];
  for (const r of rows) {
    if (r.y >= header.y) continue;                                   // title + header
    if (!r.cells.some((c) => /\b\d{10}\b/.test(c.s))) continue;      // data rows carry a 10-digit invoice
    const bucket = {};
    for (const c of r.cells) {
      const col = nearest(c.x);
      if (!col.field) continue;
      bucket[col.field] = (bucket[col.field] ? bucket[col.field] + " " : "") + c.s.trim();
    }
    const inv = (bucket.salesInvNo || "").match(/\d{10}/);
    if (!inv) continue;
    out.push({
      salesInvNo: inv[0],
      invoiceDate: (bucket.invoiceDate || "").match(/\d{2}\.\d{2}\.\d{4}/)?.[0] || "",
      deliveryDoc: (bucket.deliveryDoc || "").replace(/\D/g, ""),
      shipmentNo: (bucket.shipmentNo || "").replace(/\D/g, ""),
      supplyLocation: (bucket.supplyLocation || "").trim(),
      customerCode: (bucket.customerCode || "").replace(/\s/g, ""),
      product: (bucket.product || "").trim(),
      vehicle: (bucket.vehicle || "").replace(/\s/g, ""),
      saleQtyKL: num(bucket.saleQtyKL),
      deliveryQtyKL: num(bucket.deliveryQtyKL),
      shortageKL: num(bucket.shortageKL),
      rtkm: int(bucket.rtkm),
      freightRate: num(bucket.freightRate),
      freightAmount: num(bucket.freightAmount),
    });
  }
  return out;
}

export async function parseFreightColumnar(buffer) {
  try {
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
    const pages = [];
    const pagerender = (pageData) =>
      pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false }).then((tc) => {
        const items = [];
        for (const it of tc.items) {
          const t = it.transform;
          if (it.str && it.str.trim()) items.push({ x: Math.round(t[4]), y: Math.round(t[5]), s: it.str });
        }
        pages.push(items);
        return "";
      });
    await pdfParse(buffer, { pagerender });
    const rows = [];
    for (const items of pages) rows.push(...extractPageRows(items)); // y resets per page → group per page
    return rows.length ? rows : null;
  } catch {
    return null; // no positioned text / parse error → caller falls back to regex
  }
}
