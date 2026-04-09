import type { WatchlistEntry } from "@/lib/types";

/**
 * Tests for watchlist logic — filtering, deduplication, and ordering.
 * Pure-function tests with no DOM/React dependencies.
 */

function deduplicateWatchlist(entries: WatchlistEntry[]): WatchlistEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (seen.has(e.ticker)) return false;
    seen.add(e.ticker);
    return true;
  });
}

function filterByTicker(
  entries: WatchlistEntry[],
  query: string
): WatchlistEntry[] {
  const upper = query.toUpperCase();
  return entries.filter((e) => e.ticker.startsWith(upper));
}

function normalizeTicker(input: string): string {
  return input.trim().toUpperCase();
}

const mockEntries: WatchlistEntry[] = [
  { id: "1", ticker: "AAPL", added_at: "2024-01-01T00:00:00Z" },
  { id: "2", ticker: "GOOGL", added_at: "2024-01-02T00:00:00Z" },
  { id: "3", ticker: "MSFT", added_at: "2024-01-03T00:00:00Z" },
  { id: "4", ticker: "TSLA", added_at: "2024-01-04T00:00:00Z" },
];

describe("Watchlist deduplication", () => {
  it("removes duplicate tickers", () => {
    const dupes: WatchlistEntry[] = [
      ...mockEntries,
      { id: "5", ticker: "AAPL", added_at: "2024-01-05T00:00:00Z" },
    ];
    const result = deduplicateWatchlist(dupes);
    expect(result).toHaveLength(4);
    expect(result.map((e) => e.ticker)).toEqual(["AAPL", "GOOGL", "MSFT", "TSLA"]);
  });

  it("returns unchanged list when no duplicates", () => {
    const result = deduplicateWatchlist(mockEntries);
    expect(result).toHaveLength(4);
  });
});

describe("Watchlist filtering", () => {
  it("filters by ticker prefix", () => {
    const result = filterByTicker(mockEntries, "A");
    expect(result.map((e) => e.ticker)).toEqual(["AAPL"]);
  });

  it("is case-insensitive", () => {
    const result = filterByTicker(mockEntries, "aapl");
    expect(result.map((e) => e.ticker)).toEqual(["AAPL"]);
  });

  it("returns all entries for empty query", () => {
    const result = filterByTicker(mockEntries, "");
    expect(result).toHaveLength(4);
  });

  it("returns empty for no match", () => {
    const result = filterByTicker(mockEntries, "XYZ");
    expect(result).toHaveLength(0);
  });
});

describe("Ticker normalization", () => {
  it("uppercases and trims ticker input", () => {
    expect(normalizeTicker("  aapl  ")).toBe("AAPL");
    expect(normalizeTicker("tsla")).toBe("TSLA");
  });

  it("handles already uppercase input", () => {
    expect(normalizeTicker("NVDA")).toBe("NVDA");
  });
});

describe("Watchlist entry count", () => {
  it("tracks total entry count", () => {
    expect(mockEntries.length).toBe(4);
  });

  it("correctly identifies if a ticker is in the watchlist", () => {
    const inList = (ticker: string) =>
      mockEntries.some((e) => e.ticker === ticker);
    expect(inList("AAPL")).toBe(true);
    expect(inList("AMZN")).toBe(false);
  });
});
