"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { depotName } from "@rtkm/shared";
import { Box, Typography } from "@mui/material";
import { Card, Button } from "@/components/ui";
import { useAdminGate } from "@/lib/useAdminGate";

export default function Approvals() {
  const { loading, isAdmin } = useAdminGate();
  const [subs, setSubs] = useState([]);
  const [rtkmReqs, setRtkmReqs] = useState([]);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const [subsR, rtkmR] = await Promise.all([
      fetch("/api/admin/submissions?status=pending"),
      fetch("/api/admin/rtkm-requests?status=pending"),
    ]);
    if (subsR.ok) setSubs((await subsR.json()).submissions || []);
    if (rtkmR.ok) setRtkmReqs((await rtkmR.json()).requests || []);
  }, []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  if (loading) return <Typography sx={{ color: "text.disabled" }}>Loading…</Typography>;
  if (!isAdmin) return <NeedSignin />;

  async function act(id, action) {
    const reason = action === "reject" ? prompt("Reason (optional):") || "" : "";
    await fetch(`/api/admin/submissions/${id}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, reason }),
    });
    setMsg(action === "approve" ? "Approved." : "Rejected.");
    load();
  }
  async function actRtkm(id, action) {
    await fetch(`/api/admin/rtkm-requests/${id}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
    });
    setMsg(action === "approve" ? "RTKM updated." : "RTKM change rejected.");
    load();
  }

  return (
    <Box>
      <Typography component="h1" sx={{ mb: 0.5, fontSize: 24, fontWeight: 700, color: "text.primary" }}>Pending approvals</Typography>
      <Typography sx={{ mb: 2.5, fontSize: 14, color: "text.secondary" }}>RTKM changes from imported statements, and driver-submitted pumps.</Typography>
      {msg && <Typography sx={{ mb: 1.5, fontSize: 14, color: "info.main" }}>{msg}</Typography>}

      {/* RTKM change requests (raised when a statement's RTKM differs from the master pump) */}
      <Typography component="h2" sx={{ mb: 1, fontSize: 16, fontWeight: 700, color: "text.primary" }}>
        RTKM changes {rtkmReqs.length > 0 && <Box component="span" sx={{ ml: 0.5, px: 1, py: 0.25, borderRadius: 999, bgcolor: "rgba(245,158,11,0.18)", color: "#b45309", fontSize: 12, fontWeight: 700 }}>{rtkmReqs.length}</Box>}
      </Typography>
      {rtkmReqs.length === 0 ? (
        <Card sx={{ p: 2.5, textAlign: "center", color: "text.disabled", mb: 3 }}>No RTKM changes pending.</Card>
      ) : (
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)" }, mb: 3 }}>
          {rtkmReqs.map((r) => (
            <Card key={r.id} sx={{ p: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography sx={{ fontSize: 16, fontWeight: 700 }}>{r.roName || r.cmsCode}</Typography>
                <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: 999, fontSize: 11, fontWeight: 800, ...(r.isNew ? { bgcolor: "rgba(16,185,129,0.16)", color: "#047857" } : { bgcolor: "rgba(245,158,11,0.18)", color: "#b45309" }) }}>
                  {r.isNew ? "NEW PUMP" : "RTKM CHANGE"}
                </Box>
              </Box>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>{r.cmsCode}{r.isNew ? " · not in master" : ""}{r.source ? ` · from ${r.source}` : ""}{r.invoiceNumber ? ` · inv ${r.invoiceNumber}` : ""}</Typography>
              <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1 }}>
                {r.isNew ? (
                  <Box component="span" sx={{ px: 1.25, py: 0.5, borderRadius: 2, bgcolor: "rgba(16,185,129,0.16)", color: "#047857", fontWeight: 800 }}>Add {r.proposedRtkm} km</Box>
                ) : (
                  <>
                    <Box component="span" sx={{ px: 1.25, py: 0.5, borderRadius: 2, bgcolor: "rgba(100,116,139,0.14)", color: "text.secondary", fontWeight: 700 }}>{r.currentRtkm} km</Box>
                    <Box component="span" sx={{ color: "text.disabled" }}>→</Box>
                    <Box component="span" sx={{ px: 1.25, py: 0.5, borderRadius: 2, bgcolor: "rgba(79,70,229,0.14)", color: "primary.dark", fontWeight: 800 }}>{r.proposedRtkm} km</Box>
                  </>
                )}
              </Box>
              <Box sx={{ mt: 1.5, display: "flex", gap: 1 }}>
                <Button onClick={() => actRtkm(r.id, "approve")}>{r.isNew ? "Add pump" : "Approve"}</Button>
                <Button variant="secondary" onClick={() => actRtkm(r.id, "reject")} sx={{ borderColor: "error.light", color: "error.main", bgcolor: "transparent" }}>Reject</Button>
              </Box>
            </Card>
          ))}
        </Box>
      )}

      {/* Driver-submitted pumps */}
      <Typography component="h2" sx={{ mb: 1, fontSize: 16, fontWeight: 700, color: "text.primary" }}>Driver-submitted pumps</Typography>
      {subs.length === 0 ? (
        <Card sx={{ p: 2.5, textAlign: "center", color: "text.disabled" }}>Nothing pending. 🎉</Card>
      ) : (
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)" } }}>
          {subs.map((s) => (
            <Card key={s.id} sx={{ p: 2 }}>
              <Typography sx={{ fontSize: 18, fontWeight: 700 }}>{s.roName}</Typography>
              <Typography sx={{ fontSize: 14, color: "text.secondary" }}>{s.cmsCode} · {depotName(s.depot)} · {s.rtkm} km</Typography>
              {s.address && <Typography sx={{ mt: 0.5, fontSize: 14 }}>{s.address}</Typography>}
              {(s.submittedByName || s.submittedByPhone) && (
                <Typography sx={{ mt: 0.5, fontSize: 12, color: "text.disabled" }}>By {s.submittedByName || "—"} {s.submittedByPhone}</Typography>
              )}
              <Box sx={{ mt: 1.5, display: "flex", gap: 1 }}>
                <Button onClick={() => act(s.id, "approve")}>Approve</Button>
                <Button variant="secondary" onClick={() => act(s.id, "reject")} sx={{ borderColor: "error.light", color: "error.main", bgcolor: "transparent" }}>Reject</Button>
              </Box>
            </Card>
          ))}
        </Box>
      )}
    </Box>
  );
}

function NeedSignin() {
  return (
    <Card sx={{ p: 4, textAlign: "center" }}>
      <Typography sx={{ mb: 2, color: "text.secondary" }}>You must sign in as an admin.</Typography>
      <Button component={Link} href="/admin/signin">Go to sign in</Button>
    </Card>
  );
}
