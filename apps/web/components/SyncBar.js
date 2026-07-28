"use client";
import { useState } from "react";
import { useApp } from "@/lib/appContext";
import { api } from "@/lib/clientApi";
import { Button, Modal } from "@/components/ui";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { RefreshCw, CheckCircle2, AlertTriangle } from "@/components/icons";

// "I logged in and my data isn't here" — pull straight from Gmail.
// A single compact button so it costs no page space; the period is asked for in the dialog.
const PERIODS = [["today", "Today"], ["week", "This week"], ["month", "This month"]];

export default function SyncBar({ page, kinds, onDone, label = "Sync" }) {
  const { activeId } = useApp();
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState("week");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, text }

  async function run() {
    setBusy(true); setResult(null);
    try {
      const r = await api("/api/sync/run", {
        method: "POST",
        body: { transportId: activeId, page, kinds, period },
        timeout: 300000, retries: 0,
      });
      setResult({ ok: true, text: r.message || "Synced." });
      await onDone?.();
    } catch (e) {
      setResult({ ok: false, text: String(e.message || e) });
    } finally { setBusy(false); }
  }
  function close() { setOpen(false); setResult(null); }

  if (!activeId) return null;
  return (
    <>
      <Button size="sm" variant="secondary" Icon={RefreshCw} onClick={() => setOpen(true)}>{label}</Button>
      {open && (
        <Modal title="Sync from Gmail" onClose={close}>
          <Typography sx={{ fontSize: 14, color: "text.secondary", mb: 2 }}>
            Missing something? Pull it straight from your inbox. Choose how far back to look.
          </Typography>

          <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
            {PERIODS.map(([k, l]) => (
              <Button key={k} variant="ghost" onClick={() => setPeriod(k)} disabled={busy}
                sx={{
                  flex: 1, borderRadius: 2.5, py: 1.1, fontSize: 14, fontWeight: 700,
                  ...(period === k
                    ? { bgcolor: "#4f46e5", color: "#fff", "&:hover": { bgcolor: "#4338ca" } }
                    : { bgcolor: "rgba(79,70,229,0.08)", color: "text.secondary", "&:hover": { bgcolor: "rgba(79,70,229,0.16)" } }),
                }}>
                {l}
              </Button>
            ))}
          </Box>

          {result && (
            <Box sx={{
              mb: 2, display: "flex", alignItems: "center", gap: 1, borderRadius: 2.5, px: 1.5, py: 1.25,
              bgcolor: result.ok ? "rgba(16,185,129,0.08)" : "rgba(244,63,94,0.08)",
            }}>
              {result.ok ? <CheckCircle2 size={16} color="#059669" /> : <AlertTriangle size={16} color="#e11d48" />}
              <Typography sx={{ fontSize: 13.5, color: result.ok ? "text.primary" : "error.main" }}>{result.text}</Typography>
            </Box>
          )}

          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
            <Button variant="secondary" onClick={close} disabled={busy}>{result?.ok ? "Close" : "Cancel"}</Button>
            <Button Icon={RefreshCw} onClick={run} disabled={busy}>{busy ? "Syncing…" : result ? "Sync again" : "Sync now"}</Button>
          </Box>
        </Modal>
      )}
    </>
  );
}
