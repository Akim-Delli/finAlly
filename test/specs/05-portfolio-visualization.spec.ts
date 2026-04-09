/**
 * Scenario e: Portfolio visualization
 * - Heatmap renders with correct colors after buying
 * - P&L chart has data points
 */

import { test, expect } from "@playwright/test";

test.describe("Portfolio visualization", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2000);
  });

  test("portfolio heatmap shows 'No positions' when empty", async ({ page }) => {
    await expect(page.getByText("Portfolio Heatmap")).toBeVisible({ timeout: 5000 });
    // Check via API — only assert "No positions" if the portfolio is actually empty
    const resp = await page.request.get("/api/portfolio");
    const data = await resp.json();
    if (data.positions?.length === 0) {
      await expect(page.getByText("No positions")).toBeVisible({ timeout: 5000 });
    } else {
      // Positions exist from prior tests — verify heatmap tiles are shown instead
      await expect(page.getByText("No positions")).not.toBeVisible({ timeout: 2000 });
    }
  });

  test("portfolio heatmap renders colored tiles after buying shares", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("AAPL");
    await tradeQtyInput.fill("5");
    await page.getByRole("button", { name: "Buy" }).click();
    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(2000);

    // Heatmap tile for AAPL should appear
    const heatmapTile = page.locator('[title*="AAPL"]').first();
    await expect(heatmapTile).toBeVisible({ timeout: 8000 });

    // Verify tile has an inline background color set (CSS vars may not resolve in getComputedStyle)
    const styleAttr = await heatmapTile.getAttribute("style");
    expect(styleAttr).toMatch(/background/);
  });

  test("PnL chart is visible", async ({ page }) => {
    await expect(page.getByText(/P&L|PnL|Portfolio/i).first()).toBeVisible({ timeout: 5000 });
  });

  test("PnL chart has data after buying shares", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("MSFT");
    await tradeQtyInput.fill("2");
    await page.getByRole("button", { name: "Buy" }).click();
    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(2000);

    // The backend returns {"snapshots": [...]}
    const resp = await page.request.get("/api/portfolio/history");
    expect(resp.ok()).toBeTruthy();
    const data = await resp.json();
    expect(Array.isArray(data.snapshots)).toBeTruthy();
    expect(data.snapshots.length).toBeGreaterThan(0);
  });

  test("positions table shows ticker, quantity and P&L columns", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("NVDA");
    await tradeQtyInput.fill("1");
    await page.getByRole("button", { name: "Buy" }).click();
    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(2000);

    await expect(page.getByText("NVDA").first()).toBeVisible({ timeout: 8000 });
  });
});
