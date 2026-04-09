/**
 * Scenario b: Add and remove a ticker from the watchlist
 */

import { test, expect } from "@playwright/test";

test.describe("Watchlist management", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Wait for the app to be ready — use .first() since AAPL appears in multiple elements
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
  });

  test("can add a new ticker to the watchlist", async ({ page }) => {
    const addInput = page.getByPlaceholder("ADD TICKER");
    await addInput.click();
    await addInput.fill("PYPL");
    await page.keyboard.press("Enter");

    await expect(page.getByText("PYPL").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("11 tickers")).toBeVisible({ timeout: 5000 });
  });

  test("can remove a ticker from the watchlist", async ({ page }) => {
    await expect(page.getByText("NFLX").first()).toBeVisible({ timeout: 10000 });

    // Remove button is in the same table row as the ticker
    const nflxRow = page.locator("tr").filter({ hasText: "NFLX" });
    const removeBtn = nflxRow.locator("button", { hasText: "x" });
    await removeBtn.click();

    // NFLX should be gone — don't check absolute count since other tests share state
    await expect(page.getByText("NFLX")).not.toBeVisible({ timeout: 5000 });
  });

  test("add then remove a ticker", async ({ page }) => {
    const addInput = page.getByPlaceholder("ADD TICKER");
    await addInput.click();
    await addInput.fill("COIN");

    const addBtn = page.locator("button", { hasText: "+" });
    await addBtn.click();

    await expect(page.getByText("COIN").first()).toBeVisible({ timeout: 10000 });

    const coinRow = page.locator("tr").filter({ hasText: "COIN" });
    const removeBtn = coinRow.locator("button", { hasText: "x" });
    await removeBtn.click();

    await expect(page.getByText("COIN")).not.toBeVisible({ timeout: 5000 });
  });
});
