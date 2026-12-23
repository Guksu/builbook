import { test, expect, type Page } from "@playwright/test";

// Alt+S 상태 순환.

async function createProjectAndOpen(page: Page, title = "상태 단축키 테스트") {
  await page.goto("/dashboard");
  await expect(page.getByText("아직 작품이 없어요")).toBeVisible();
  await page.getByRole("button", { name: "첫 작품 만들기" }).click();
  await page.getByPlaceholder(/회귀한 검사/).fill(title);
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/.+/);
}

test("Alt+S로 현재 문서 상태가 초고→퇴고→완료로 돈다", async ({ page }) => {
  await createProjectAndOpen(page);
  await page.locator("main .prose-editor").click();
  await page.keyboard.press("Alt+s");
  await expect(page.getByRole("treeitem", { name: "1화" }).getByRole("img", { name: "상태: 퇴고" })).toBeVisible();
  await page.keyboard.press("Alt+s");
  await expect(page.getByRole("treeitem", { name: "1화" }).getByRole("img", { name: "상태: 완료" })).toBeVisible();
});
