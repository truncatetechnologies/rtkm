"use client";
import { useAdminGate } from "@/lib/useAdminGate";
import SubscriptionsManager from "@/components/SubscriptionsManager";
import { Box, Typography } from "@mui/material";

// Google / phone-PIN admin surface for subscription management (lives in the /admin shell).
export default function AdminSubscriptions() {
  const { isAdmin } = useAdminGate();
  if (!isAdmin) return <Box sx={{ p: 3 }}><Typography>Checking access…</Typography></Box>;
  return <SubscriptionsManager />;
}
