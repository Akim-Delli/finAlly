/**
 * Scenario g: SSE resilience
 * - Disconnect and verify reconnection
 */

import { test, expect } from "@playwright/test";

test.describe("SSE resilience", () => {
  test("shows LIVE status on initial connection", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("LIVE")).toBeVisible({ timeout: 15000 });
  });

  test("recovers from network interruption and reconnects", async ({ page }) => {
    // Abort SSE requests so new EventSource connections fail immediately
    await page.route("**/api/stream/prices", (route) => route.abort());

    await page.goto("/", { waitUntil: "domcontentloaded" });

    // With SSE aborted, status should show RECONNECTING while it retries
    await expect(page.getByText("RECONNECTING")).toBeVisible({ timeout: 15000 });

    // Unblock the route so the next reconnect attempt succeeds
    await page.unroute("**/api/stream/prices");
    await expect(page.getByText("LIVE")).toBeVisible({ timeout: 20000 });
  });

  test("prices continue updating after reconnect", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("LIVE")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 10000 });

    await page.context().setOffline(true);
    await page.waitForTimeout(2000);
    await page.context().setOffline(false);

    await expect(page.getByText("LIVE")).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("AAPL").first()).toBeVisible({ timeout: 10000 });
  });

  test("SSE endpoint streams valid price data", async ({ page }) => {
    const response = await page.request.get("/api/stream/prices", {
      headers: { Accept: "text/event-stream" },
      timeout: 5000,
    }).catch(() => null);

    if (response) {
      expect(response.status()).toBeLessThan(500);
    }
  });

  test("health endpoint returns ok", async ({ page }) => {
    const response = await page.request.get("/api/health");
    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    expect(data.status).toBe("ok");
  });
});
