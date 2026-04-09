/**
 * Scenario f: AI chat (mocked)
 * - Send a message, receive a response
 * - Trade execution shown inline
 */

import { test, expect } from "@playwright/test";

// The mock LLM response (from chat.py _MOCK_RESPONSE):
// message: "Portfolio looks balanced. AAPL is your largest position."
// trades: [], watchlist_changes: []

test.describe("AI chat (mocked)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("AI Assistant")).toBeVisible({ timeout: 5000 });
  });

  test("chat panel is visible and shows placeholder text", async ({ page }) => {
    await expect(page.getByText("AI Assistant")).toBeVisible();
    await expect(
      page.getByPlaceholder("Ask FinAlly... (Enter to send)")
    ).toBeVisible();
  });

  test("send a message and receive AI response", async ({ page }) => {
    const chatInput = page.getByPlaceholder("Ask FinAlly... (Enter to send)");
    await chatInput.fill("How does my portfolio look?");
    await page.keyboard.press("Enter");

    await expect(page.getByText("How does my portfolio look?")).toBeVisible({ timeout: 5000 });

    await expect(
      page.getByText("Portfolio looks balanced. AAPL is your largest position.")
    ).toBeVisible({ timeout: 15000 });
  });

  test("send via Send button", async ({ page }) => {
    const chatInput = page.getByPlaceholder("Ask FinAlly... (Enter to send)");
    await chatInput.fill("What should I buy?");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(page.getByText("What should I buy?")).toBeVisible({ timeout: 5000 });
    await expect(
      page.getByText("Portfolio looks balanced. AAPL is your largest position.")
    ).toBeVisible({ timeout: 15000 });
  });

  test("input clears after sending", async ({ page }) => {
    const chatInput = page.getByPlaceholder("Ask FinAlly... (Enter to send)");
    await chatInput.fill("Test message");
    await page.keyboard.press("Enter");
    await expect(chatInput).toHaveValue("", { timeout: 5000 });
  });

  test("multiple messages accumulate in history", async ({ page }) => {
    const chatInput = page.getByPlaceholder("Ask FinAlly... (Enter to send)");

    await chatInput.fill("First question");
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("Portfolio looks balanced. AAPL is your largest position.")
    ).toBeVisible({ timeout: 15000 });

    await chatInput.fill("Second question");
    await page.keyboard.press("Enter");

    await expect(page.getByText("First question")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("Second question")).toBeVisible({ timeout: 5000 });
  });

  test("can toggle chat panel closed and open", async ({ page }) => {
    await page.getByRole("button", { name: "Hide AI Chat" }).click();
    await expect(page.getByText("AI Assistant")).not.toBeVisible({ timeout: 3000 });

    await page.getByRole("button", { name: "Show AI Chat" }).click();
    await expect(page.getByText("AI Assistant")).toBeVisible({ timeout: 3000 });
  });
});
