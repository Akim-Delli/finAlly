"use client";

import { useEffect, useRef } from "react";
import type { PortfolioSnapshot } from "@/lib/types";
import { fmtPrice } from "@/lib/format";

interface PnLChartProps {
  history: PortfolioSnapshot[];
}

export default function PnLChart({ history }: PnLChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;

    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, W, H);

    if (history.length < 2) {
      ctx.fillStyle = "#6e7681";
      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("Waiting for portfolio history...", W / 2, H / 2);
      return;
    }

    const PAD_L = 64;
    const PAD_R = 16;
    const PAD_T = 16;
    const PAD_B = 28;

    const values = history.map((s) => s.total_value);
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const rangeV = maxV - minV || 1;

    const chartW = W - PAD_L - PAD_R;
    const chartH = H - PAD_T - PAD_B;

    const toX = (i: number) => PAD_L + (i / (history.length - 1)) * chartW;
    const toY = (v: number) =>
      PAD_T + chartH - ((v - minV) / rangeV) * chartH;

    // Grid lines
    ctx.strokeStyle = "rgba(42,48,68,0.8)";
    ctx.lineWidth = 0.5;
    const GRID_LINES = 4;
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#6e7681";
    ctx.textAlign = "right";
    for (let i = 0; i <= GRID_LINES; i++) {
      const v = minV + (i / GRID_LINES) * rangeV;
      const y = toY(v);
      ctx.beginPath();
      ctx.moveTo(PAD_L, y);
      ctx.lineTo(W - PAD_R, y);
      ctx.stroke();
      ctx.fillText(`$${fmtPrice(v)}`, PAD_L - 4, y + 3);
    }

    // Time labels
    ctx.textAlign = "center";
    ctx.fillStyle = "#6e7681";
    ctx.font = "9px 'JetBrains Mono', monospace";
    const firstLabel = new Date(history[0].recorded_at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const lastLabel = new Date(
      history[history.length - 1].recorded_at
    ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    ctx.fillText(firstLabel, PAD_L, H - PAD_B + 14);
    ctx.fillText(lastLabel, W - PAD_R, H - PAD_B + 14);

    // Determine color based on net performance
    const isUp = values[values.length - 1] >= values[0];
    const lineColor = isUp ? "#26a641" : "#da3633";

    // Area fill
    const grad = ctx.createLinearGradient(0, PAD_T, 0, H - PAD_B);
    grad.addColorStop(
      0,
      isUp ? "rgba(38,166,65,0.22)" : "rgba(218,54,51,0.22)"
    );
    grad.addColorStop(1, "rgba(13,17,23,0)");

    ctx.beginPath();
    ctx.moveTo(PAD_L, H - PAD_B);
    history.forEach((s, i) => ctx.lineTo(toX(i), toY(s.total_value)));
    ctx.lineTo(toX(history.length - 1), H - PAD_B);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    history.forEach((s, i) => {
      const x = toX(i);
      const y = toY(s.total_value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Current value dot
    const lastX = toX(history.length - 1);
    const lastY = toY(values[values.length - 1]);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();
  }, [history]);

  const latest = history.length > 0 ? history[history.length - 1].total_value : null;
  const first = history.length > 0 ? history[0].total_value : null;
  const netChange = latest !== null && first !== null ? latest - first : null;

  return (
    <div
      className="panel"
      style={{ display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" }}
    >
      <div
        className="panel-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <span>Portfolio P&L</span>
        {netChange !== null && (
          <span
            style={{
              fontSize: "11px",
              fontWeight: 600,
              color: netChange >= 0 ? "var(--color-up)" : "var(--color-down)",
            }}
          >
            {netChange >= 0 ? "+" : ""}${fmtPrice(netChange)}
          </span>
        )}
      </div>
      <div ref={containerRef} style={{ flex: 1, position: "relative" }}>
        <canvas
          ref={canvasRef}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        />
      </div>
    </div>
  );
}
