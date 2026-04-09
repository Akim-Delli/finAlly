# Task #4 Complete — Frontend Engineer

**To:** team-lead
**From:** Frontend Engineer
**Status:** Task #4 COMPLETE

## Summary

The full Next.js frontend trading terminal has been built per PLAN.md §§2 and 10. All missing components have been created and assembled into a complete single-page trading workstation.

## New Files Created

### Components

- `frontend/components/ChatPanel.tsx` — AI assistant sidebar with scrolling message history, loading indicator ("Thinking..."), inline trade/watchlist action tags, Enter-to-send support
- `frontend/components/PositionsTable.tsx` — Tabular view of open positions: ticker, qty, avg cost, live price (from SSE), unrealized P&L, % change
- `frontend/components/PnLChart.tsx` — Canvas-drawn line chart of portfolio value over time from `/api/portfolio/history` with area fill and grid lines
- `frontend/components/TradeBar.tsx` — Horizontal trade input bar with ticker field, qty field, live price preview, Buy/Sell buttons, success/error feedback

### Main Page

- `frontend/app/page.tsx` — Full trading terminal layout: 3-column CSS grid with watchlist left, chart+positions center, right panel with chat toggle plus heatmap/PnL mini-views

### Tests

- `frontend/__tests__/format.test.ts` — Unit tests for all `lib/format.ts` helpers
- `frontend/__tests__/portfolio.test.ts` — Unit tests for P&L calculations, total value, snapshot ordering, and display formatting
- `frontend/__tests__/watchlist.test.ts` — Unit tests for deduplication, filtering, normalization, and entry tracking

### Config

- `frontend/jest.config.js` — Jest configuration with ts-jest, `@/` path alias mapping

## Updated Files

- `frontend/app/page.tsx` — Replaced scaffold with full terminal layout
- `frontend/app/layout.tsx` — Updated metadata title/description
- `frontend/components/PortfolioHeatmap.tsx` — Fixed TypeScript error (removed non-existent `.sum` property on Array)
- `frontend/package.json` — Added `test` script, `recharts` dependency, `jest` + `ts-jest` devDependencies

## Action Required

Run the following to install charting and test dependencies, then build:

```bash
cd frontend
npm install recharts jest ts-jest
npm run build
```

The build produces `frontend/out/` (static export) ready to be served by FastAPI.

To run unit tests:
```bash
cd frontend
npm test
```

## Layout Design

- 3-column CSS grid: 280px watchlist | 1fr center | 300px right panel
- 2-row center: main chart top, positions table bottom
- Right panel: chat toggle button, then either full ChatPanel OR stacked heatmap+PnL when chat is hidden; when chat is open, 140px mini-strip at bottom shows both heatmap and PnL side-by-side
- All colors match spec: `#0d1117` bg, `#ecad0a` accent, `#209dd7` blue, `#753991` purple buy/submit buttons
- Price flash CSS animations (`.flash-up`, `.flash-down`) already in globals.css and used by WatchlistPanel

## Key Design Points

- No charting library dependency for core charts — both MainChart and PnLChart use native Canvas API for performance
- ChatPanel fires `onTradeComplete` and `onWatchlistChange` callbacks after successful AI-executed actions, triggering portfolio/watchlist refreshes
- TradeBar shows live price preview from SSE PriceMap when ticker is typed
- PositionsTable uses SSE live prices with fallback to last API price for real-time updates without polling
- Static export config already present in `next.config.ts` (`output: 'export'`, `images.unoptimized: true`)
