"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { WatchlistEntry, PriceMap, SparkPoint } from "@/lib/types";
import { fmtPrice, fmtPct, pnlClass } from "@/lib/format";
import Sparkline from "./Sparkline";

interface WatchlistPanelProps {
  watchlist: WatchlistEntry[];
  prices: PriceMap;
  sparklines: Record<string, SparkPoint[]>;
  seedPrices: Record<string, number>;
  selectedTicker: string | null;
  onSelect: (ticker: string) => void;
  onAdd: (ticker: string) => void;
  onRemove: (ticker: string) => void;
}

export default function WatchlistPanel({
  watchlist,
  prices,
  sparklines,
  seedPrices,
  selectedTicker,
  onSelect,
  onAdd,
  onRemove,
}: WatchlistPanelProps) {
  const [addInput, setAddInput] = useState("");
  const [flashMap, setFlashMap] = useState<Record<string, "up" | "down">>({});
  const prevPricesRef = useRef<Record<string, number>>({});

  // Detect price changes and trigger flash
  useEffect(() => {
    const updates: Record<string, "up" | "down"> = {};
    for (const [ticker, update] of Object.entries(prices)) {
      const prev = prevPricesRef.current[ticker];
      if (prev !== undefined && prev !== update.price) {
        updates[ticker] = update.price > prev ? "up" : "down";
      }
      prevPricesRef.current[ticker] = update.price;
    }
    if (Object.keys(updates).length === 0) return;

    setFlashMap((cur) => ({ ...cur, ...updates }));
    const timer = setTimeout(() => {
      setFlashMap((cur) => {
        const next = { ...cur };
        for (const t of Object.keys(updates)) delete next[t];
        return next;
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [prices]);

  const handleAdd = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (addInput.trim()) {
        onAdd(addInput.trim().toUpperCase());
        setAddInput("");
      }
    },
    [addInput, onAdd]
  );

  return (
    <div
      className="panel"
      style={{ display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" }}
    >
      <div className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>Watchlist</span>
        <span style={{ color: "var(--text-muted)" }}>{watchlist.length} tickers</span>
      </div>

      {/* Add ticker form */}
      <form
        onSubmit={handleAdd}
        style={{
          display: "flex",
          gap: "4px",
          padding: "6px 8px",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <input
          className="terminal-input"
          style={{ flex: 1 }}
          value={addInput}
          onChange={(e) => setAddInput(e.target.value.toUpperCase())}
          placeholder="ADD TICKER"
          maxLength={10}
        />
        <button type="submit" className="btn btn-primary" style={{ padding: "5px 10px" }}>
          +
        </button>
      </form>

      {/* Table */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        <table className="data-table" style={{ tableLayout: "fixed" }}>
          <colgroup>
            <col style={{ width: "52px" }} />
            <col style={{ width: "70px" }} />
            <col style={{ width: "54px" }} />
            <col style={{ width: "80px" }} />
            <col style={{ width: "22px" }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Sym</th>
              <th>Price</th>
              <th>Chg%</th>
              <th>Chart</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {watchlist.map((entry) => {
              const p = prices[entry.ticker];
              const spark = sparklines[entry.ticker] ?? [];
              const seed = seedPrices[entry.ticker];
              const pct =
                p && seed
                  ? ((p.price - seed) / seed) * 100
                  : p?.change_percent ?? 0;
              const dir = p?.direction ?? "flat";
              const flash = flashMap[entry.ticker];
              const isSelected = selectedTicker === entry.ticker;

              return (
                <tr
                  key={entry.ticker}
                  onClick={() => onSelect(entry.ticker)}
                  className={flash ? `flash-${flash}` : undefined}
                  style={{
                    cursor: "pointer",
                    background: isSelected
                      ? "rgba(32, 157, 215, 0.12)"
                      : undefined,
                    borderLeft: isSelected
                      ? "2px solid var(--accent-blue)"
                      : "2px solid transparent",
                  }}
                >
                  <td>
                    <span
                      style={{
                        fontWeight: 700,
                        color: isSelected
                          ? "var(--accent-blue)"
                          : "var(--text-primary)",
                        fontSize: "11px",
                      }}
                    >
                      {entry.ticker}
                    </span>
                  </td>
                  <td style={{ fontFamily: "monospace" }}>
                    {p ? (
                      <span className={dirClass(dir)}>
                        {fmtPrice(p.price)}
                      </span>
                    ) : (
                      <span className="text-muted">--</span>
                    )}
                  </td>
                  <td>
                    {p ? (
                      <span className={pnlClass(pct)} style={{ fontSize: "10px" }}>
                        {fmtPct(pct)}
                      </span>
                    ) : (
                      <span className="text-muted">--</span>
                    )}
                  </td>
                  <td style={{ padding: "2px 8px" }}>
                    <Sparkline data={spark} width={76} height={24} direction={dir} />
                  </td>
                  <td style={{ padding: "2px 4px" }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove(entry.ticker);
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "var(--text-muted)",
                        fontSize: "12px",
                        padding: "0",
                        lineHeight: 1,
                      }}
                      title={`Remove ${entry.ticker}`}
                    >
                      x
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function dirClass(dir: "up" | "down" | "flat"): string {
  if (dir === "up") return "text-up";
  if (dir === "down") return "text-down";
  return "text-flat";
}
