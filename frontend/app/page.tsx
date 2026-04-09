"use client";

import { useState, useCallback } from "react";
import Header from "@/components/Header";
import WatchlistPanel from "@/components/WatchlistPanel";
import MainChart from "@/components/MainChart";
import PortfolioHeatmap from "@/components/PortfolioHeatmap";
import PnLChart from "@/components/PnLChart";
import PositionsTable from "@/components/PositionsTable";
import TradeBar from "@/components/TradeBar";
import ChatPanel from "@/components/ChatPanel";
import { usePriceStream } from "@/lib/usePriceStream";
import { usePortfolio } from "@/lib/usePortfolio";
import { useWatchlist } from "@/lib/useWatchlist";

export default function TradingTerminal() {
  const [selectedTicker, setSelectedTicker] = useState<string | null>("AAPL");
  const [chatOpen, setChatOpen] = useState(true);

  const { prices, sparklines, status, seedPrices } = usePriceStream();
  const { portfolio, history, refresh: refreshPortfolio } = usePortfolio();
  const { watchlist, add: addTicker, remove: removeTicker, reload: reloadWatchlist } = useWatchlist();

  const handleTradeComplete = useCallback(() => {
    refreshPortfolio();
  }, [refreshPortfolio]);

  const handleWatchlistChange = useCallback(() => {
    reloadWatchlist();
  }, [reloadWatchlist]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        overflow: "hidden",
        background: "var(--bg-primary)",
      }}
    >
      {/* Header bar */}
      <Header portfolio={portfolio} status={status} />

      {/* Trade bar */}
      <TradeBar prices={prices} onTradeComplete={handleTradeComplete} />

      {/* Main content area */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "280px 1fr 300px",
          gridTemplateRows: "1fr 1fr",
          gap: "4px",
          padding: "4px",
          overflow: "hidden",
          minHeight: 0,
        }}
      >
        {/* Left column: Watchlist (spans both rows) */}
        <div
          style={{
            gridRow: "1 / 3",
            gridColumn: "1",
            overflow: "hidden",
            minHeight: 0,
          }}
        >
          <WatchlistPanel
            watchlist={watchlist}
            prices={prices}
            sparklines={sparklines}
            seedPrices={seedPrices}
            selectedTicker={selectedTicker}
            onSelect={setSelectedTicker}
            onAdd={addTicker}
            onRemove={removeTicker}
          />
        </div>

        {/* Center top: Main chart */}
        <div
          style={{
            gridRow: "1",
            gridColumn: "2",
            overflow: "hidden",
            minHeight: 0,
          }}
        >
          <MainChart
            ticker={selectedTicker}
            prices={prices}
            sparklines={sparklines}
          />
        </div>

        {/* Center bottom: Positions table */}
        <div
          style={{
            gridRow: "2",
            gridColumn: "2",
            overflow: "hidden",
            minHeight: 0,
          }}
        >
          <PositionsTable
            positions={portfolio?.positions ?? []}
            prices={prices}
            onSelect={setSelectedTicker}
          />
        </div>

        {/* Right column: Heatmap + PnL chart + chat toggle */}
        <div
          style={{
            gridRow: "1 / 3",
            gridColumn: "3",
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            overflow: "hidden",
            minHeight: 0,
          }}
        >
          {/* Chat toggle button */}
          <div style={{ flexShrink: 0, display: "flex", gap: "4px" }}>
            <button
              onClick={() => setChatOpen((v) => !v)}
              style={{
                flex: 1,
                background: chatOpen ? "rgba(117,57,145,0.25)" : "var(--bg-secondary)",
                border: "1px solid var(--border-color)",
                borderColor: chatOpen ? "var(--accent-purple)" : "var(--border-color)",
                color: chatOpen ? "var(--accent-purple)" : "var(--text-muted)",
                cursor: "pointer",
                fontSize: "10px",
                fontFamily: "inherit",
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                padding: "5px 10px",
                transition: "all 150ms",
              }}
            >
              {chatOpen ? "Hide AI Chat" : "Show AI Chat"}
            </button>
          </div>

          {chatOpen ? (
            /* AI Chat panel */
            <div style={{ flex: 1, overflow: "hidden", minHeight: 0 }}>
              <ChatPanel
                onTradeComplete={handleTradeComplete}
                onWatchlistChange={handleWatchlistChange}
              />
            </div>
          ) : (
            /* Portfolio panels when chat is hidden */
            <>
              <div style={{ flex: 1, overflow: "hidden", minHeight: 0 }}>
                <PortfolioHeatmap
                  positions={portfolio?.positions ?? []}
                  onSelect={setSelectedTicker}
                />
              </div>
              <div style={{ flex: 1, overflow: "hidden", minHeight: 0 }}>
                <PnLChart history={history} />
              </div>
            </>
          )}

          {/* Always visible: heatmap + pnl when chat is open (stacked small) */}
          {chatOpen && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "4px",
                height: "140px",
                flexShrink: 0,
              }}
            >
              <PortfolioHeatmap
                positions={portfolio?.positions ?? []}
                onSelect={setSelectedTicker}
              />
              <PnLChart history={history} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
