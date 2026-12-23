import { test, expect } from "@playwright/test";

// 영감 서랍(AI 발상)을 뺀 뒤(2026-12): 예전에 저장하기로 고른 API 키가 localStorage에 평문으로
// 남아 있으면 앱을 열 때 지운다. 지우는 화면이 없어졌기 때문이다.

test("예전에 저장한 AI 키가 남아 있으면 앱을 열 때 지운다", async ({ page }) => {
  await page.goto("/dashboard");
  await page.evaluate(() => localStorage.setItem("builbook:ai-key", "sk-ant-test-leftover"));
  await page.reload();
  await expect(page.getByRole("button", { name: "첫 작품 만들기" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("builbook:ai-key"))).toBeNull();
});
