"use client";

import type { Position, PriceMap } from "@/lib/types";
import { fmtPrice, fmtDollar, fmtPct, fmtQty, pnlClass } from "@/lib/format";

interface PositionsTableProps {
  positions: Position[];
  prices: PriceMap;
  onSelect?: (ticker: string) => void;
}

export default function PositionsTable({
  positions,
  prices,
  onSelect,
}: PositionsTableProps) {
  const rows = positions.filter((p) => p.quantity > 0);

  return (
    <div
      className="panel"
      style={{ display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" }}
    >
      <div className="panel-header">Positions</div>

      <div style={{ flex: 1, overflowY: "auto" }}>
        {rows.length === 0 ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              color: "var(--text-muted)",
              fontSize: "11px",
            }}
          >
            No open positions
          </div>
        ) : (
          <table className="data-table" style={{ tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: "54px" }} />
              <col style={{ width: "52px" }} />
              <col style={{ width: "66px" }} />
              <col style={{ width: "66px" }} />
              <col style={{ width: "72px" }} />
              <col style={{ width: "54px" }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Sym</th>
                <th>Qty</th>
                <th>Avg Cost</th>
                <th>Price</th>
                <th>Unreal P&L</th>
                <th>Chg%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((pos) => {
                const live = prices[pos.ticker];
                const currentPrice = live?.price ?? pos.current_price;
                const unrealized =
                  (currentPrice - pos.avg_cost) * pos.quantity;
                const pnlPct =
                  pos.avg_cost > 0
                    ? ((currentPrice - pos.avg_cost) / pos.avg_cost) * 100
                    : 0;

                return (
                  <tr
                    key={pos.ticker}
                    style={{ cursor: onSelect ? "pointer" : undefined }}
                    onClick={() => onSelect?.(pos.ticker)}
                  >
                    <td>
                      <span
                        style={{
                          fontWeight: 700,
                          color: "var(--text-primary)",
                          fontSize: "11px",
                        }}
                      >
                        {pos.ticker}
                      </span>
                    </td>
                    <td style={{ fontFamily: "monospace" }}>
                      {fmtQty(pos.quantity)}
                    </td>
                    <td style={{ fontFamily: "monospace" }}>
                      ${fmtPrice(pos.avg_cost)}
                    </td>
                    <td style={{ fontFamily: "monospace" }}>
                      ${fmtPrice(currentPrice)}
                    </td>
                    <td className={pnlClass(unrealized)} style={{ fontFamily: "monospace" }}>
                      {fmtDollar(unrealized, true)}
                    </td>
                    <td className={pnlClass(pnlPct)} style={{ fontSize: "10px" }}>
                      {fmtPct(pnlPct)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
