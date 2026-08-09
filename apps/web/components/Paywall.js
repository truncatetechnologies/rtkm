"use client";
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { api } from "@/lib/clientApi";
import { Button } from "@/components/ui";
import { AlertTriangle, Wallet, LogOut, WhatsApp } from "@/components/icons";

// Full-screen "pay to continue" gate shown to an owner/manager whose trial/subscription has ended
// (or whose transport the admin has blocked). Drivers never see this.
export default function Paywall({ subscription, transport, onLogout }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { api("/api/plan-config").then((d) => setCfg(d.planConfig)).catch(() => {}); }, []);

  const blocked = subscription?.blocked;
  const wasTrial = subscription?.plan === "starter";
  const phone = cfg?.contactPhone || "8630374591";
  const price = cfg?.premiumPrice ?? 1000;
  const days = cfg?.premiumDays ?? 20;
  const waLink = `https://wa.me/91${String(phone).replace(/\D/g, "")}?text=${encodeURIComponent(`Hi, I want to activate the Premium plan for my transport "${transport?.name || ""}" on RTKM.`)}`;

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2, bgcolor: "#0f172a" }}>
      <Box sx={{ width: "100%", maxWidth: 460, borderRadius: 5, bgcolor: "background.paper", p: { xs: 3, sm: 4 }, boxShadow: 24, textAlign: "center" }}>
        <Box sx={{ mx: "auto", mb: 2, width: 64, height: 64, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "rgba(245,158,11,0.12)" }}>
          <AlertTriangle size={32} color="#f59e0b" />
        </Box>
        <Typography sx={{ fontSize: 22, fontWeight: 800, color: "text.primary" }}>
          {blocked ? "Access paused" : wasTrial ? "Your free trial has ended" : "Subscription expired"}
        </Typography>
        <Typography sx={{ mt: 1, fontSize: 14.5, color: "text.secondary", lineHeight: 1.6 }}>
          {blocked
            ? `Access to "${transport?.name || "your transport"}" is currently paused. Please contact us to reactivate.`
            : `Your access to "${transport?.name || "your transport"}" has ended. Renew with the Premium plan to keep using RTKM — your data is safe and waiting.`}
        </Typography>

        {!blocked && (
          <Box sx={{ mt: 2.5, borderRadius: 3, border: "1px solid", borderColor: "rgba(79,70,229,0.25)", bgcolor: "rgba(79,70,229,0.05)", p: 2 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, color: "#4f46e5", textTransform: "uppercase", letterSpacing: 0.5 }}>Premium plan</Typography>
            <Typography sx={{ mt: 0.5, fontSize: 26, fontWeight: 800, color: "text.primary" }}>₹{Number(price).toLocaleString("en-IN")}<Typography component="span" sx={{ fontSize: 15, fontWeight: 600, color: "text.secondary" }}> / {days} days</Typography></Typography>
          </Box>
        )}

        <Box sx={{ mt: 2.5, borderRadius: 3, bgcolor: "rgba(16,185,129,0.08)", p: 2 }}>
          <Typography sx={{ fontSize: 13, color: "text.secondary" }}>To pay & activate, contact us:</Typography>
          <Typography sx={{ mt: 0.25, fontSize: 22, fontWeight: 800, color: "success.main", letterSpacing: 0.5 }}>
            <Box component="a" href={`tel:${phone}`} sx={{ color: "inherit", textDecoration: "none" }}>📞 {phone}</Box>
          </Typography>
        </Box>

        <Box sx={{ mt: 3, display: "flex", flexDirection: "column", gap: 1 }}>
          <Button Icon={WhatsApp} onClick={() => window.open(waLink, "_blank")} sx={{ bgcolor: "#25D366", "&:hover": { bgcolor: "#1eb959" } }}>WhatsApp us to activate</Button>
          <Button variant="secondary" Icon={LogOut} onClick={onLogout}>Log out</Button>
        </Box>
        <Typography sx={{ mt: 2, fontSize: 12, color: "text.disabled" }}>Already paid? It activates as soon as we confirm — refresh this page.</Typography>
      </Box>
    </Box>
  );
}
