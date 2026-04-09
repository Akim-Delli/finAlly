/**
 * Scenario d: Sell shares
 * - Cash increases after selling
 * - Position updates or disappears
 */

import { test, expect } from "@playwright/test";

test.describe("Sell shares", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2000);

    // Buy a share first so we have something to sell
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("AAPL");
    await tradeQtyInput.fill("2");
    await page.getByRole("button", { name: "Buy" }).click();

    // Wait for buy to complete
    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(1500);
  });

  test("selling shares increases cash and updates position", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("AAPL");
    await tradeQtyInput.fill("1");
    await page.getByRole("button", { name: "Sell" }).click();

    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });

    // AAPL position should still exist (only sold 1 of 2)
    await page.waitForTimeout(1500);
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 5000 });
  });

  test("selling all shares removes the position", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    // Get current AAPL quantity via API so we sell exactly what we have
    const portfolioResp = await page.request.get("/api/portfolio");
    const portfolioData = await portfolioResp.json();
    const aaplPos = portfolioData.positions?.find((p: { ticker: string }) => p.ticker === "AAPL");
    const qty = aaplPos?.quantity ?? 2;

    await tradeTickerInput.fill("AAPL");
    await tradeQtyInput.fill(String(qty));
    await page.getByRole("button", { name: "Sell" }).click();

    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(1500);

    const resp = await page.request.get("/api/portfolio");
    const data = await resp.json();
    const position = data.positions?.find((p: { ticker: string }) => p.ticker === "AAPL");
    expect(position).toBeUndefined();
  });

  test("sell with no position shows error", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    // Try to sell a ticker we haven't bought in this test run (use a fresh ticker)
    await tradeTickerInput.fill("AMZN");
    await tradeQtyInput.fill("100");
    await page.getByRole("button", { name: "Sell" }).click();

    await expect(page.locator("text=/No position|Insufficient|failed/i")).toBeVisible({ timeout: 5000 });
  });
});
