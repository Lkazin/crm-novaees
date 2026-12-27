"use client";

import React, { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

export function TrialCountdownBadge({
  expiresAt,
  onExpired,
}: {
  expiresAt?: string;
  onExpired?: () => void;
}) {
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!expiresAt) return 0;
    const target = Date.parse(expiresAt);
    return Number.isFinite(target) ? Math.max(0, target - Date.now()) : 0;
  });
  const firedRef = useRef(false);

  useEffect(() => {
    if (!expiresAt) return;
    const target = Date.parse(expiresAt);
    if (!Number.isFinite(target)) return;
    firedRef.current = false;

    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && !firedRef.current) {
        firedRef.current = true;
        onExpired?.();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt, onExpired]);

  if (!expiresAt) return null;

  const isUrgent = remainingMs <= 24 * 3600 * 1000;

  return (
    <span
      title={`Expira em ${new Date(expiresAt).toLocaleString("pt-BR")}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 10px",
        borderRadius: "999px",
        fontSize: "12px",
        fontWeight: 800,
        fontVariantNumeric: "tabular-nums",
        background: isUrgent ? "#ffe4e6" : "#f5f3ff",
        border: `1px solid ${isUrgent ? "#fda4af" : "#c4b5fd"}`,
        color: isUrgent ? "#be123c" : "#6d28d9",
      }}
    >
      <Clock size={13} />
      {remainingMs > 0 ? `Tempo restante: ${formatRemaining(remainingMs)}` : "Tempo encerrado"}
    </span>
  );
}
