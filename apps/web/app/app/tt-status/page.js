"use client";
import { useMemo, useState } from "react";
import { useApp } from "@/lib/appContext";
import { useApi } from "@/lib/useApi";
import { Card, Button, Badge, PageLoader } from "@/components/ui";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { WhatsApp, Copy, CheckCircle2, Truck } from "@/components/icons";

// "UP65RT6695" → "UP 65 RT 6695" (how transporters write it in the group message).
function prettyReg(r) {
  const s = String(r || "").replace(/\s/g, "").toUpperCase();
  const m = s.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : s;
}

function buildMessage(rows, transportName) {
  const avail = rows.filter((r) => r.status === "available");
  const trip = rows.filter((r) => r.status === "on_trip");
  const lines = ["Good morning sir", "Available TT For Loading"];
  let n = 1;
  avail.forEach((r) => lines.push(`${n++}- ${prettyReg(r.registrationNo)}  D/H ok`));
  if (trip.length) {
    lines.push("              On trip");
    trip.forEach((r) => lines.push(`${n++}- ${prettyReg(r.registrationNo)}`));
  }
  lines.push("", transportName || "");
  return lines.join("\n");
}

export default function TTStatus() {
  const { activeId } = useApp();
  const { data, isLoading } = useApi(activeId ? `/api/tt-status?transportId=${activeId}` : null);
  const [overrides, setOverrides] = useState({}); // truckId -> status (manual flips over the auto-guess)
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() => {
    const base = data?.rows || [];
    return base.map((r) => ({ ...r, status: overrides[r.id] || r.status }));
  }, [data, overrides]);

  const message = useMemo(() => buildMessage(rows, data?.transportName), [rows, data]);
  const availCount = rows.filter((r) => r.status === "available").length;
  const tripCount = rows.filter((r) => r.status === "on_trip").length;

  function flip(r) {
    setOverrides((o) => ({ ...o, [r.id]: r.status === "available" ? "on_trip" : "available" }));
  }
  function sendWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
  }
  async function copy() {
    try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }

  if (!activeId) return <Card>Select or create a transport first.</Card>;
  if (isLoading && !data) return <PageLoader label="Loading tankers…" />;

  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1.1fr 1fr" } }}>
      {/* Left: tankers with auto-guessed status (tap a chip to flip) */}
      <Card>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Tankers</Typography>
          <Box sx={{ display: "flex", gap: 0.5 }}>
            <Badge tone="green">{availCount} available</Badge>
            <Badge tone="yellow">{tripCount} on trip</Badge>
          </Box>
        </Box>
        <Typography sx={{ fontSize: 12.5, color: "text.secondary", mb: 1.5 }}>
          Status is auto-guessed from the last 2 days of trips. Tap a tanker to flip it before sending.
        </Typography>
        {rows.length === 0 && <Typography sx={{ color: "text.disabled" }}>No tankers yet.</Typography>}
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
          {rows.map((r) => {
            const avail = r.status === "available";
            return (
              <Box key={r.id} onClick={() => flip(r)}
                sx={{
                  display: "flex", alignItems: "center", gap: 1.5, cursor: "pointer", borderRadius: 2.5, px: 1.5, py: 1,
                  border: "1px solid", borderColor: avail ? "rgba(16,185,129,0.35)" : "rgba(245,158,11,0.35)",
                  bgcolor: avail ? "rgba(16,185,129,0.06)" : "rgba(245,158,11,0.06)",
                  "&:hover": { filter: "brightness(0.98)" },
                }}>
                <Box component={Truck} size={18} sx={{ color: avail ? "#059669" : "#b45309" }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14.5, fontWeight: 700, color: "text.primary" }}>{prettyReg(r.registrationNo)}</Typography>
                  {r.name && <Typography sx={{ fontSize: 12, color: "text.disabled" }}>{r.name}</Typography>}
                </Box>
                <Badge tone={avail ? "green" : "yellow"}>{avail ? "Available" : "On trip"}</Badge>
              </Box>
            );
          })}
        </Box>
      </Card>

      {/* Right: the message preview + send */}
      <Card sx={{ display: "flex", flexDirection: "column" }}>
        <Typography sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>WhatsApp message</Typography>
        <Box component="textarea" readOnly value={message}
          sx={{
            flex: 1, minHeight: 260, resize: "vertical", width: "100%", borderRadius: 2.5, border: "1px solid", borderColor: "divider",
            p: 1.5, fontSize: 14, fontFamily: "inherit", lineHeight: 1.7, color: "text.primary", bgcolor: "rgba(255,255,255,0.7)", outline: "none",
          }} />
        <Box sx={{ mt: 1.5, display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Button Icon={WhatsApp} onClick={sendWhatsApp}>Send on WhatsApp</Button>
          <Button variant="secondary" Icon={copied ? CheckCircle2 : Copy} onClick={copy}>{copied ? "Copied" : "Copy"}</Button>
        </Box>
        <Typography sx={{ mt: 1, fontSize: 12, color: "text.disabled" }}>
          Opens WhatsApp with the message ready — pick the depot group (Nayara, HPCL Mughal Sarai…) and send.
        </Typography>
      </Card>
    </Box>
  );
}
