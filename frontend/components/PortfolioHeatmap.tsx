"use client";

import { useMemo } from "react";
import type { Position } from "@/lib/types";
import { fmtPct, fmtPrice } from "@/lib/format";

interface PortfolioHeatmapProps {
  positions: Position[];
  onSelect?: (ticker: string) => void;
}

interface Rect {
  ticker: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pnl_percent: number;
  value: number;
}

function pnlToColor(pct: number): string {
  const clamped = Math.max(-15, Math.min(15, pct));
  if (clamped >= 0) {
    const intensity = clamped / 15;
    const r = Math.round(20 + (38 - 20) * intensity);
    const g = Math.round(100 + (166 - 100) * intensity);
    const b = Math.round(40 + (65 - 40) * intensity);
    return `rgb(${r},${g},${b})`;
  } else {
    const intensity = Math.abs(clamped) / 15;
    const r = Math.round(100 + (218 - 100) * intensity);
    const g = Math.round(30 + (54 - 30) * intensity);
    const b = Math.round(30 + (51 - 30) * intensity);
    return `rgb(${r},${g},${b})`;
  }
}

/** Simple squarified treemap layout */
function treemap(
  items: { ticker: string; value: number; pnl_percent: number }[],
  x: number,
  y: number,
  w: number,
  h: number
): Rect[] {
  if (items.length === 0) return [];

  const rects: Rect[] = [];
  let remaining = [...items];
  let rx = x, ry = y, rw = w, rh = h;

  while (remaining.length > 0) {
    const totalRemaining = remaining.reduce((s, i) => s + i.value, 0);
    if (totalRemaining === 0) break;

    // Pick a row
    const isHorizontal = rw >= rh;
    const rowItems: typeof remaining = [];
    let rowSum = 0;
    let bestRatio = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = [...rowItems, remaining[i]];
      const candidateSum = rowSum + remaining[i].value;
      const rowDim = isHorizontal
        ? (candidateSum / totalRemaining) * rw
        : (candidateSum / totalRemaining) * rh;
      let worstRatio = 0;
      for (const item of candidate) {
        const cellDim = isHorizontal
          ? (item.value / candidateSum) * rh
          : (item.value / candidateSum) * rw;
        const ratio = Math.max(rowDim / cellDim, cellDim / rowDim);
        if (ratio > worstRatio) worstRatio = ratio;
      }
      if (worstRatio < bestRatio) {
        bestRatio = worstRatio;
        rowItems.push(remaining[i]);
        rowSum = candidateSum;
      } else {
        break;
      }
    }

    // Layout this row
    const rowFrac = rowSum / totalRemaining;
    let offset = 0;
    for (const item of rowItems) {
      const frac = item.value / rowSum;
      if (isHorizontal) {
        const cw = rowFrac * rw;
        const ch = frac * rh;
        rects.push({
          ticker: item.ticker,
          x: rx,
          y: ry + offset,
          w: cw,
          h: ch,
          pnl_percent: item.pnl_percent,
          value: item.value,
        });
        offset += ch;
      } else {
        const cw = frac * rw;
        const ch = rowFrac * rh;
        rects.push({
          ticker: item.ticker,
          x: rx + offset,
          y: ry,
          w: cw,
          h: ch,
          pnl_percent: item.pnl_percent,
          value: item.value,
        });
        offset += cw;
      }
    }

    remaining = remaining.slice(rowItems.length);
    if (isHorizontal) {
      rx += rowFrac * rw;
      rw -= rowFrac * rw;
    } else {
      ry += rowFrac * rh;
      rh -= rowFrac * rh;
    }
  }

  return rects;
}

export default function PortfolioHeatmap({
  positions,
  onSelect,
}: PortfolioHeatmapProps) {
  const items = useMemo(
    () =>
      positions
        .filter((p) => p.quantity > 0)
        .map((p) => ({
          ticker: p.ticker,
          value: p.current_price * p.quantity,
          pnl_percent: p.pnl_percent,
          unrealized_pnl: p.unrealized_pnl,
        }))
        .sort((a, b) => b.value - a.value),
    [positions]
  );

  const rects = useMemo(() => treemap(items, 0, 0, 100, 100), [items]);

  if (items.length === 0) {
    return (
      <div
        className="panel"
        style={{ display: "flex", flexDirection: "column", height: "100%" }}
      >
        <div className="panel-header">Portfolio Heatmap</div>
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--text-muted)",
            fontSize: "11px",
          }}
        >
          No positions
        </div>
      </div>
    );
  }

  return (
    <div
      className="panel"
      style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}
    >
      <div className="panel-header">Portfolio Heatmap</div>
      <div
        style={{ flex: 1, position: "relative" }}
        role="img"
        aria-label="Portfolio heatmap"
      >
        {rects.map((r) => (
          <div
            key={r.ticker}
            onClick={() => onSelect?.(r.ticker)}
            title={`${r.ticker}: ${fmtPct(r.pnl_percent)} P&L`}
            style={{
              position: "absolute",
              left: `${r.x}%`,
              top: `${r.y}%`,
              width: `${r.w}%`,
              height: `${r.h}%`,
              background: pnlToColor(r.pnl_percent),
              border: "1px solid var(--bg-primary)",
              boxSizing: "border-box",
              cursor: "pointer",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              transition: "filter 150ms",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.filter = "brightness(1.2)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.filter = "";
            }}
          >
            {r.w > 8 && r.h > 6 && (
              <>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: Math.min(14, r.w * 0.8) + "px",
                    color: "rgba(255,255,255,0.95)",
                    lineHeight: 1.2,
                  }}
                >
                  {r.ticker}
                </span>
                {r.h > 12 && (
                  <span
                    style={{
                      fontSize: Math.min(10, r.w * 0.6) + "px",
                      color: "rgba(255,255,255,0.75)",
                    }}
                  >
                    {fmtPct(r.pnl_percent)}
                  </span>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
