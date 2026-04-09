"use client";

import type { ConnectionStatus, Portfolio } from "@/lib/types";
import { fmtDollar, fmtPrice, pnlClass } from "@/lib/format";

interface HeaderProps {
  portfolio: Portfolio | null;
  status: ConnectionStatus;
}

const STATUS_COLORS: Record<ConnectionStatus, string> = {
  connected: "#26a641",
  reconnecting: "#ecad0a",
  disconnected: "#da3633",
};

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  connected: "LIVE",
  reconnecting: "RECONNECTING",
  disconnected: "DISCONNECTED",
};

export default function Header({ portfolio, status }: HeaderProps) {
  const totalValue = portfolio?.total_value ?? 0;
  const cash = portfolio?.cash_balance ?? 0;
  const pnl = portfolio?.unrealized_pnl ?? 0;

  return (
    <header
      style={{
        background: "var(--bg-secondary)",
        borderBottom: "1px solid var(--border-color)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 16px",
        height: "40px",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {/* Brand */}
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <span
          style={{
            color: "var(--accent-yellow)",
            fontWeight: 700,
            fontSize: "14px",
            letterSpacing: "0.12em",
          }}
        >
          FINALLY
        </span>
        <span
          style={{
            color: "var(--text-muted)",
            fontSize: "9px",
            letterSpacing: "0.1em",
          }}
        >
          AI TRADING WORKSTATION
        </span>
      </div>

      {/* Portfolio metrics */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "24px",
          fontSize: "11px",
        }}
      >
        <Metric label="PORTFOLIO" value={`$${fmtPrice(totalValue)}`} />
        <Metric label="CASH" value={`$${fmtPrice(cash)}`} />
        <Metric
          label="UNREAL P&L"
          value={fmtDollar(pnl, true)}
          valueClass={pnlClass(pnl)}
        />
      </div>

      {/* Connection status */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <span
          style={{
            width: "7px",
            height: "7px",
            borderRadius: "50%",
            background: STATUS_COLORS[status],
            boxShadow:
              status === "connected"
                ? `0 0 6px ${STATUS_COLORS[status]}`
                : "none",
            display: "inline-block",
            transition: "background 300ms",
          }}
        />
        <span
          style={{
            fontSize: "9px",
            letterSpacing: "0.08em",
            color: STATUS_COLORS[status],
          }}
        >
          {STATUS_LABELS[status]}
        </span>
      </div>
    </header>
  );
}

function Metric({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
      <span
        style={{
          fontSize: "9px",
          color: "var(--text-muted)",
          letterSpacing: "0.06em",
        }}
      >
        {label}
      </span>
      <span
        className={valueClass}
        style={{
          fontWeight: 600,
          fontSize: "12px",
          color: valueClass ? undefined : "var(--text-primary)",
        }}
      >
        {value}
      </span>
    </div>
  );
}
