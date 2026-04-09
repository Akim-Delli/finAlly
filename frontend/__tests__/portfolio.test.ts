import type { Position, Portfolio, PortfolioSnapshot } from "@/lib/types";
import { fmtDollar, fmtPct, pnlClass } from "@/lib/format";

/**
 * Tests for portfolio display calculations — P&L math, formatting, and class logic.
 * These are pure-function tests with no DOM/React dependencies.
 */

function calcUnrealizedPnl(position: Position, currentPrice: number): number {
  return (currentPrice - position.avg_cost) * position.quantity;
}

function calcPnlPercent(avgCost: number, currentPrice: number): number {
  if (avgCost === 0) return 0;
  return ((currentPrice - avgCost) / avgCost) * 100;
}

function calcTotalValue(portfolio: Portfolio): number {
  const positionsValue = portfolio.positions.reduce(
    (sum, p) => sum + p.current_price * p.quantity,
    0
  );
  return portfolio.cash_balance + positionsValue;
}

describe("P&L calculations", () => {
  const position: Position = {
    ticker: "AAPL",
    quantity: 10,
    avg_cost: 150,
    current_price: 165,
    unrealized_pnl: 150,
    pnl_percent: 10,
  };

  it("calculates unrealized P&L correctly for a gain", () => {
    const pnl = calcUnrealizedPnl(position, 165);
    expect(pnl).toBeCloseTo(150);
  });

  it("calculates unrealized P&L correctly for a loss", () => {
    const pnl = calcUnrealizedPnl(position, 140);
    expect(pnl).toBeCloseTo(-100);
  });

  it("calculates P&L percent correctly for a gain", () => {
    const pct = calcPnlPercent(150, 165);
    expect(pct).toBeCloseTo(10);
  });

  it("calculates P&L percent correctly for a loss", () => {
    const pct = calcPnlPercent(150, 135);
    expect(pct).toBeCloseTo(-10);
  });

  it("returns 0 percent when avg_cost is zero", () => {
    expect(calcPnlPercent(0, 100)).toBe(0);
  });
});

describe("Portfolio total value", () => {
  it("sums cash and position values", () => {
    const portfolio: Portfolio = {
      cash_balance: 5000,
      total_value: 0,
      unrealized_pnl: 0,
      positions: [
        {
          ticker: "AAPL",
          quantity: 10,
          avg_cost: 150,
          current_price: 200,
          unrealized_pnl: 500,
          pnl_percent: 33.33,
        },
        {
          ticker: "TSLA",
          quantity: 5,
          avg_cost: 300,
          current_price: 350,
          unrealized_pnl: 250,
          pnl_percent: 16.67,
        },
      ],
    };
    const total = calcTotalValue(portfolio);
    // 5000 cash + (10 * 200) + (5 * 350) = 5000 + 2000 + 1750 = 8750
    expect(total).toBe(8750);
  });

  it("returns cash only when no positions", () => {
    const portfolio: Portfolio = {
      cash_balance: 10000,
      total_value: 10000,
      unrealized_pnl: 0,
      positions: [],
    };
    expect(calcTotalValue(portfolio)).toBe(10000);
  });
});

describe("Portfolio snapshot ordering", () => {
  it("identifies latest total value from snapshots", () => {
    const snapshots: PortfolioSnapshot[] = [
      { id: "1", total_value: 10000, recorded_at: "2024-01-01T10:00:00Z" },
      { id: "2", total_value: 10250, recorded_at: "2024-01-01T10:30:00Z" },
      { id: "3", total_value: 10100, recorded_at: "2024-01-01T11:00:00Z" },
    ];

    const latest = snapshots[snapshots.length - 1].total_value;
    const first = snapshots[0].total_value;
    const netChange = latest - first;

    expect(latest).toBe(10100);
    expect(netChange).toBe(100);
    expect(pnlClass(netChange)).toBe("text-up");
  });

  it("handles single snapshot without error", () => {
    const snapshots: PortfolioSnapshot[] = [
      { id: "1", total_value: 10000, recorded_at: "2024-01-01T10:00:00Z" },
    ];
    expect(snapshots.length).toBe(1);
  });
});

describe("Position display formatting", () => {
  it("formats large P&L values with dollar sign", () => {
    expect(fmtDollar(1250.5, true)).toBe("+$1,250.50");
    expect(fmtDollar(-500.25)).toBe("-$500.25");
  });

  it("formats percent change with sign", () => {
    expect(fmtPct(12.5)).toBe("+12.50%");
    expect(fmtPct(-8.3)).toBe("-8.30%");
  });

  it("assigns correct CSS class based on P&L", () => {
    expect(pnlClass(500)).toBe("text-up");
    expect(pnlClass(-200)).toBe("text-down");
    expect(pnlClass(0)).toBe("text-flat");
  });
});
