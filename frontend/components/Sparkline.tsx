"use client";

import type { SparkPoint } from "@/lib/types";

interface SparklineProps {
  data: SparkPoint[];
  width?: number;
  height?: number;
  direction?: "up" | "down" | "flat";
}

export default function Sparkline({
  data,
  width = 80,
  height = 28,
  direction = "flat",
}: SparklineProps) {
  if (data.length < 2) {
    return (
      <svg width={width} height={height} style={{ display: "block" }}>
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="var(--text-muted)"
          strokeWidth={1}
          opacity={0.4}
        />
      </svg>
    );
  }

  const prices = data.map(([, p]) => p);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const pad = 2;
  const w = width - pad * 2;
  const h = height - pad * 2;

  const pts = data.map(([, price], i) => {
    const x = pad + (i / (data.length - 1)) * w;
    const y = pad + h - ((price - min) / range) * h;
    return `${x},${y}`;
  });

  const pathD = `M ${pts.join(" L ")}`;

  const color =
    direction === "up"
      ? "var(--color-up)"
      : direction === "down"
      ? "var(--color-down)"
      : "var(--text-secondary)";

  // Build fill area path
  const firstX = pad;
  const lastX = pad + w;
  const bottomY = pad + h;
  const fillD = `M ${firstX},${bottomY} L ${pts.join(" L ")} L ${lastX},${bottomY} Z`;

  return (
    <svg width={width} height={height} style={{ display: "block" }}>
      <defs>
        <linearGradient id={`sg-${direction}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <path d={fillD} fill={`url(#sg-${direction})`} />
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
