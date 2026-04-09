"use client";

import { useEffect, useRef } from "react";
import type { SparkPoint, PriceMap } from "@/lib/types";
import { fmtPrice } from "@/lib/format";

interface MainChartProps {
  ticker: string | null;
  prices: PriceMap;
  sparklines: Record<string, SparkPoint[]>;
}

export default function MainChart({ ticker, prices, sparklines }: MainChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const data = ticker ? (sparklines[ticker] ?? []) : [];
  const current = ticker ? prices[ticker] : null;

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

    // Background
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, W, H);

    if (data.length < 2) {
      ctx.fillStyle = "#6e7681";
      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        ticker ? `Waiting for data — ${ticker}` : "Select a ticker",
        W / 2,
        H / 2
      );
      return;
    }

    const PAD_L = 60;
    const PAD_R = 16;
    const PAD_T = 24;
    const PAD_B = 32;

    const prices_arr = data.map(([, p]) => p);
    const minP = Math.min(...prices_arr);
    const maxP = Math.max(...prices_arr);
    const rangeP = maxP - minP || 1;

    const chartW = W - PAD_L - PAD_R;
    const chartH = H - PAD_T - PAD_B;

    const toX = (i: number) => PAD_L + (i / (data.length - 1)) * chartW;
    const toY = (p: number) =>
      PAD_T + chartH - ((p - minP) / rangeP) * chartH;

    // Grid lines
    ctx.strokeStyle = "rgba(42,48,68,0.8)";
    ctx.lineWidth = 0.5;
    const GRID_LINES = 5;
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#6e7681";
    ctx.textAlign = "right";
    for (let i = 0; i <= GRID_LINES; i++) {
      const p = minP + (i / GRID_LINES) * rangeP;
      const y = toY(p);
      ctx.beginPath();
      ctx.moveTo(PAD_L, y);
      ctx.lineTo(W - PAD_R, y);
      ctx.stroke();
      ctx.fillText(`$${fmtPrice(p)}`, PAD_L - 4, y + 3);
    }

    // Time labels (first and last)
    ctx.textAlign = "center";
    ctx.fillStyle = "#6e7681";
    ctx.font = "9px 'JetBrains Mono', monospace";
    const firstTs = new Date(data[0][0]).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const lastTs = new Date(data[data.length - 1][0]).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    ctx.fillText(firstTs, PAD_L, H - PAD_B + 14);
    ctx.fillText(lastTs, W - PAD_R, H - PAD_B + 14);

    // Area fill
    const isUp =
      data[data.length - 1][1] >= data[0][1];
    const lineColor = isUp ? "#26a641" : "#da3633";
    const grad = ctx.createLinearGradient(0, PAD_T, 0, H - PAD_B);
    grad.addColorStop(0, isUp ? "rgba(38,166,65,0.25)" : "rgba(218,54,51,0.25)");
    grad.addColorStop(1, "rgba(13,17,23,0)");

    ctx.beginPath();
    ctx.moveTo(PAD_L, H - PAD_B);
    data.forEach(([, p], i) => {
      ctx.lineTo(toX(i), toY(p));
    });
    ctx.lineTo(toX(data.length - 1), H - PAD_B);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    data.forEach(([, p], i) => {
      if (i === 0) ctx.moveTo(toX(i), toY(p));
      else ctx.lineTo(toX(i), toY(p));
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // Last price dot
    const lastX = toX(data.length - 1);
    const lastY = toY(data[data.length - 1][1]);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();
  }, [data, ticker]);

  return (
    <div
      className="panel"
      style={{ display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" }}
    >
      <div
        className="panel-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <span>{ticker ?? "CHART"}</span>
        {current && (
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <span
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              ${fmtPrice(current.price)}
            </span>
            <span
              className={
                current.direction === "up"
                  ? "text-up"
                  : current.direction === "down"
                  ? "text-down"
                  : "text-flat"
              }
              style={{ fontSize: "11px" }}
            >
              {current.change >= 0 ? "+" : ""}
              {current.change.toFixed(2)} (
              {current.change_percent >= 0 ? "+" : ""}
              {current.change_percent.toFixed(2)}%)
            </span>
          </div>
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
