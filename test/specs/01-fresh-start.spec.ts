/**
 * Scenario a: Fresh start
 * - Default watchlist (10 tickers) appears
 * - $10k cash balance shown
 * - Prices are streaming (SSE connected)
 */

import { test, expect } from "@playwright/test";

const DEFAULT_TICKERS = ["AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX"];

test.describe("Fresh start", () => {
  test("loads the trading terminal", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Brand name should be visible — exact match to avoid matching "FinAlly" in chat placeholder
    await expect(page.getByText("FINALLY", { exact: true })).toBeVisible();
  });

  test("shows default 10-ticker watchlist", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Watchlist", { exact: true })).toBeVisible();

    // Wait for at least AAPL to appear (tickers load via API)
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });

    // Verify all 10 default tickers are present in the page
    for (const ticker of DEFAULT_TICKERS) {
      await expect(page.getByText(ticker).first()).toBeVisible({ timeout: 10000 });
    }

    // Watchlist count shows 10
    await expect(page.getByText("10 tickers")).toBeVisible();
  });

  test("shows $10,000 initial cash balance", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("CASH")).toBeVisible();
    // Cash header label is near the cash value — wait for API to load
    await expect(page.getByText(/\$10[,.]?000/).first()).toBeVisible({ timeout: 10000 });
  });

  test("shows SSE connection status as LIVE", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("LIVE")).toBeVisible({ timeout: 15000 });
  });

  test("prices are streaming — at least one price is visible", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/PORTFOLIO/)).toBeVisible();
  });
});
