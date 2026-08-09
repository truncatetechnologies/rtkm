"use client";
import { useState } from "react";
import { api } from "@/lib/clientApi";
import { useApi } from "@/lib/useApi";
import { Card, Button, Input, Field, Table, Td, Tr, Badge, rupee, useConfirm, SkeletonPage } from "@/components/ui";
import { Box, Typography } from "@mui/material";
import { Wallet, CheckCircle2, Ban, Sparkles, RefreshCw } from "@/components/icons";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

function statusBadge(s) {
  if (!s) return <Badge tone="gray">—</Badge>;
  if (s.blocked) return <Badge tone="red">Blocked</Badge>;
  if (s.expired) return <Badge tone="red">Expired</Badge>;
  if (s.plan === "premium") return <Badge tone="green">Premium · {s.daysLeft}d</Badge>;
  return <Badge tone={s.daysLeft <= 3 ? "yellow" : "green"}>Trial · {s.daysLeft}d</Badge>;
}

export default function SubscriptionsManager() {
  const { data, mutate, isLoading } = useApi("/api/admin/transports");
  const rows = data?.transports || [];
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const { confirm, ConfirmModal } = useConfirm();

  async function act(id, action, label, opts = {}) {
    if (opts.confirm && !(await confirm(opts.confirm))) return;
    setBusy(`${id}:${action}`); setMsg("");
    try {
      await api(`/api/admin/transports/${id}`, { method: "POST", body: { action, ...opts.body } });
      setMsg(`${label} done.`); mutate();
    } catch (e) { setMsg(String(e.message || e)); } finally { setBusy(""); }
  }

  if (isLoading && !data) return <SkeletonPage cols={5} />;

  return (
    <Box>
      <Typography sx={{ mb: 2, fontSize: 14, color: "text.secondary" }}>
        Every transporter starts on a free <b>Starter</b> trial. When it ends they're blocked until you activate <b>Premium</b> (after payment). Drivers keep working throughout.
      </Typography>

      <PlanConfigCard planConfig={data?.planConfig} onSaved={() => { setMsg("Plan settings saved."); mutate(); }} />

      {msg && <Typography sx={{ mb: 1.5, borderRadius: 3, bgcolor: "rgba(16,185,129,0.08)", px: 2, py: 1, fontSize: 14, color: "success.main" }}>{msg}</Typography>}

      <Table head={["Transporter", "Owner", "Plan / status", "Started", "Expires", "Actions"]}>
        {rows.map((t) => {
          const s = t.subscription;
          const b = (a) => busy === `${t.id}:${a}`;
          return (
            <Tr key={t.id}>
              <Td sx={{ fontWeight: 600, color: "text.primary" }}>{t.name}</Td>
              <Td>{t.ownerName}{t.ownerPhone ? <Typography component="span" sx={{ display: "block", fontSize: 12, color: "text.disabled" }}>{t.ownerPhone}</Typography> : null}</Td>
              <Td>{statusBadge(s)}</Td>
              <Td sx={{ fontSize: 13 }}>{fmt(s?.startAt)}</Td>
              <Td sx={{ fontSize: 13 }}>{fmt(s?.endAt)}</Td>
              <Td>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, justifyContent: "flex-end" }}>
                  <Button size="sm" Icon={Sparkles} onClick={() => act(t.id, "premium", "Premium activated", { confirm: { title: `Activate Premium for ${t.name}?`, message: "Confirm payment received. This extends access by the Premium period.", confirmLabel: "Activate Premium" } })} disabled={!!busy}>{b("premium") ? "…" : "Premium"}</Button>
                  <Button size="sm" variant="secondary" Icon={RefreshCw} onClick={() => act(t.id, "starter", "Trial reset")} disabled={!!busy}>{b("starter") ? "…" : "Reset trial"}</Button>
                  {s?.blocked
                    ? <Button size="sm" variant="secondary" Icon={CheckCircle2} onClick={() => act(t.id, "unblock", "Unblocked")} disabled={!!busy}>{b("unblock") ? "…" : "Unblock"}</Button>
                    : <Button size="sm" variant="danger" Icon={Ban} onClick={() => act(t.id, "block", "Blocked", { confirm: { title: `Block ${t.name}?`, message: "The owner & managers will immediately see the pay screen. Drivers keep working.", confirmLabel: "Block", danger: true } })} disabled={!!busy}>{b("block") ? "…" : "Block"}</Button>}
                </Box>
              </Td>
            </Tr>
          );
        })}
        {rows.length === 0 && <Tr><Td sx={{ color: "text.disabled" }}>No transporters yet.</Td></Tr>}
      </Table>
      {ConfirmModal}
    </Box>
  );
}

function PlanConfigCard({ planConfig, onSaved }) {
  const [f, setF] = useState(null);
  const cfg = f || planConfig || { starterDays: 10, premiumDays: 20, premiumPrice: 1000, contactPhone: "8630374591" };
  const set = (k) => (e) => setF({ ...cfg, [k]: e.target.value });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api("/api/admin/plan-config", { method: "PUT", body: {
        starterDays: Number(cfg.starterDays), premiumDays: Number(cfg.premiumDays),
        premiumPrice: Number(cfg.premiumPrice), contactPhone: String(cfg.contactPhone),
      } });
      onSaved?.();
    } finally { setBusy(false); }
  }

  return (
    <Card sx={{ mb: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
        <Wallet size={18} color="#4f46e5" />
        <Typography sx={{ fontSize: 16, fontWeight: 700, color: "text.primary" }}>Plan settings</Typography>
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4,1fr)" }, gap: 1.5, alignItems: "flex-end" }}>
        <Field label="Starter (free) days"><Input type="number" value={cfg.starterDays} onChange={set("starterDays")} /></Field>
        <Field label="Premium days"><Input type="number" value={cfg.premiumDays} onChange={set("premiumDays")} /></Field>
        <Field label="Premium price (₹)"><Input type="number" value={cfg.premiumPrice} onChange={set("premiumPrice")} /></Field>
        <Field label="Contact phone"><Input value={cfg.contactPhone} onChange={set("contactPhone")} /></Field>
      </Box>
      <Box sx={{ mt: 1.5 }}><Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save plan settings"}</Button></Box>
    </Card>
  );
}
