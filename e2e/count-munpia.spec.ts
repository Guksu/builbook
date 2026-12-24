import { test, expect, type Page } from "@playwright/test";

// 글자 수는 문피아 글쓰기 창과 같다(2026-12-24): 띄어쓰기는 모두 세고 줄바꿈·빈 줄은 세지 않는다.
// 아래 글은 작가가 문피아에 붙여 101자로 나온 것을 확인한 글이다.
const SAMPLE = [
  "비가 그친 골목 끝에 낡은 간판 하나가 희미하게 켜져 있었다.",
  "나는 젖은 우산을 접고  천천히 그 문 앞으로 다가가 섰다.",
  "안에서 누군가 내 이름을 아주 작은 소리로 두 번이나 불렀다.",
].join("\n\n\n\n");

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function openWithSample(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "첫 작품 만들기" }).click();
  await page.getByPlaceholder(/회귀한 검사/).fill("글자 수 테스트");
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/.+/);
  await page.evaluate((text) => navigator.clipboard.writeText(text), SAMPLE);
  await page.locator("main .prose-editor").click();
  await page.keyboard.press("ControlOrMeta+v");
}

const mainCount = (page: Page) => page.locator("main").getByText(/\d자$/);

/** 저장된 첫 문서를 읽고, patch가 있으면 고쳐 쓴다. */
function storedDoc(page: Page, patch?: Record<string, unknown>) {
  return page.evaluate(
    (p) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const req = indexedDB.open("builbook");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction("documents", "readwrite");
          const store = tx.objectStore("documents");
          const all = store.getAll();
          let doc: Record<string, unknown> = {};
          all.onsuccess = () => {
            doc = { ...all.result[0], ...p };
            if (p) {
              delete doc.countRule;
              store.put(doc);
            }
          };
          tx.oncomplete = () => {
            db.close();
            resolve(doc);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    patch,
  );
}

/** 집필 기록에 쌓인 글자 수 순증감의 합. */
function loggedChars(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open("builbook");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const all = db.transaction("writingLogs", "readonly").objectStore("writingLogs").getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            db.close();
            resolve(all.result.reduce((sum, log) => sum + (log.netChars ?? 0), 0));
          };
        };
      }),
  );
}

test("문피아에서 101자인 글은 에디터와 집필 현황에서도 101자다", async ({ page }) => {
  await openWithSample(page);
  await expect(mainCount(page)).toContainText("101자");
  await expect.poll(async () => (await storedDoc(page)).charCount).toBe(101);

  await page.keyboard.press("ControlOrMeta+Shift+1"); // 집필 현황 — 회차 분량표
  await expect(page.getByRole("complementary").getByText("101자").first()).toBeVisible();
});

test("옛 기준으로 저장된 회차도 열면 새 기준으로 보인다", async ({ page }) => {
  await openWithSample(page);
  await expect.poll(async () => (await storedDoc(page)).charCount).toBe(101);
  await storedDoc(page, { charCount: 117 }); // 줄바꿈을 두 자씩 세던 때의 값
  await page.reload();

  await expect(mainCount(page)).toContainText("101자");
  await expect(page.getByText(/117/)).toHaveCount(0);

  // 이어 쓴 분량만 집필 기록에 남는다(기준이 바뀐 차이 -16자는 들어가지 않는다)
  await page.locator("main .prose-editor").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("가나");
  await expect.poll(async () => (await storedDoc(page)).charCount).toBe(103);
  await expect.poll(() => loggedChars(page)).toBe(103); // 붙인 101자 + 이어 쓴 2자
});
