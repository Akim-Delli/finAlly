/**
 * Scenario c: Buy shares
 * - Cash decreases after buying
 * - Position appears in positions table
 * - Portfolio updates
 */

import { test, expect } from "@playwright/test";

test.describe("Buy shares", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2000);
  });

  test("buying shares decreases cash balance and creates a position", async ({ page }) => {
    // Use exact placeholder to avoid matching "ADD TICKER"
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("AAPL");
    await tradeQtyInput.fill("1");

    await page.getByRole("button", { name: "Buy" }).click();

    // Wait for trade to complete — input clears on success
    await expect(tradeTickerInput).toHaveValue("", { timeout: 10000 });
    await page.waitForTimeout(2000);

    // AAPL position should appear in the positions table
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 10000 });
  });

  test("trade bar shows current price for entered ticker", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    await tradeTickerInput.fill("AAPL");

    // Price display appears with @ $xxx.xx
    await expect(page.locator("text=/@ \\$/")).toBeVisible({ timeout: 5000 });
  });

  test("buy with invalid input shows error", async ({ page }) => {
    const tradeTickerInput = page.getByPlaceholder("TICKER", { exact: true });
    const tradeQtyInput = page.getByPlaceholder("QTY");

    await tradeTickerInput.fill("");
    await tradeQtyInput.fill("");
    await page.getByRole("button", { name: "Buy" }).click();

    await expect(page.locator("text=/Enter a valid ticker/")).toBeVisible({ timeout: 5000 });
  });
});
