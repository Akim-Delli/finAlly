"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import type { PriceMap } from "@/lib/types";
import { fmtPrice } from "@/lib/format";

interface TradeBarProps {
  prices: PriceMap;
  onTradeComplete?: () => void;
}

export default function TradeBar({ prices, onTradeComplete }: TradeBarProps) {
  const [ticker, setTicker] = useState("");
  const [qty, setQty] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const currentPrice = ticker ? (prices[ticker.toUpperCase()]?.price ?? null) : null;

  const execute = useCallback(
    async (side: "buy" | "sell") => {
      const symbol = ticker.trim().toUpperCase();
      const quantity = parseFloat(qty);
      if (!symbol || isNaN(quantity) || quantity <= 0) {
        setIsError(true);
        setStatus("Enter a valid ticker and quantity");
        return;
      }
      setLoading(true);
      setStatus(null);
      try {
        const result = await api.executeTrade({ ticker: symbol, quantity, side });
        setIsError(!result.success);
        setStatus(result.message);
        if (result.success) {
          setTicker("");
          setQty("");
          onTradeComplete?.();
        }
      } catch (e) {
        setIsError(true);
        setStatus(e instanceof Error ? e.message : "Trade failed");
      } finally {
        setLoading(false);
      }
    },
    [ticker, qty, onTradeComplete]
  );

  return (
    <div
      className="panel"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "6px 10px",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          fontSize: "10px",
          fontWeight: 600,
          letterSpacing: "0.08em",
          color: "var(--text-muted)",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        Trade
      </span>

      <input
        className="terminal-input"
        style={{ width: "80px" }}
        value={ticker}
        onChange={(e) => setTicker(e.target.value.toUpperCase())}
        placeholder="TICKER"
        maxLength={10}
        disabled={loading}
      />

      <input
        className="terminal-input"
        style={{ width: "80px" }}
        type="number"
        min="0"
        step="any"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        placeholder="QTY"
        disabled={loading}
      />

      {currentPrice !== null && (
        <span
          style={{
            fontSize: "11px",
            color: "var(--text-secondary)",
            whiteSpace: "nowrap",
            minWidth: "60px",
          }}
        >
          @ ${fmtPrice(currentPrice)}
        </span>
      )}

      <button
        className="btn btn-buy"
        onClick={() => execute("buy")}
        disabled={loading}
        style={{ minWidth: "52px" }}
      >
        {loading ? "..." : "Buy"}
      </button>

      <button
        className="btn btn-sell"
        onClick={() => execute("sell")}
        disabled={loading}
        style={{ minWidth: "52px" }}
      >
        {loading ? "..." : "Sell"}
      </button>

      {status && (
        <span
          style={{
            fontSize: "11px",
            color: isError ? "var(--color-down)" : "var(--color-up)",
            flex: 1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {status}
        </span>
      )}
    </div>
  );
}
