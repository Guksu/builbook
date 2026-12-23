import { test, expect, type Page } from "@playwright/test";

// 백업 파일을 만들고 그 텍스트를 돌려준다(다운로드 스트림을 그대로 읽는다).
async function exportBackup(page: Page): Promise<string> {
  await page.getByRole("button", { name: "백업", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "백업 · 복원" });
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "지금 백업하기" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function createProject(page: Page, title: string) {
  const isFirst = await page
    .getByRole("button", { name: "첫 작품 만들기" })
    .isVisible()
    .catch(() => false);
  await page
    .getByRole("button", { name: isFirst ? "첫 작품 만들기" : "+ 새 작품" })
    .click();
  await page.getByPlaceholder(/회귀한 검사/).fill(title);
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/.+/);
  await page.goto("/dashboard");
}

test("백업한 적 없으면 배너가 뜨고, 백업하면 사라진다", async ({ page }) => {
  await page.goto("/dashboard");
  // 작품이 0개일 때는 겁주지 않는다 — 배너 없음
  await expect(page.getByRole("status", { name: "백업 안내" })).toHaveCount(0);

  await createProject(page, "백업 대상 작품");
  await expect(page.getByRole("status", { name: "백업 안내" })).toContainText("아직 백업한 적이 없어요");

  const text = await exportBackup(page);
  const parsed = JSON.parse(text);
  expect(parsed.format).toBe("builbook-backup");
  expect(parsed.data.projects).toHaveLength(1);
  expect(parsed.data.projects[0].title).toBe("백업 대상 작품");

  await page.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("status", { name: "백업 안내" })).toHaveCount(0);
});

test("백업 파일을 다른 브라우저 상태에 합치면 작품이 복원된다", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  await createProject(page, "복원될 작품");
  const backupText = await exportBackup(page);
  await page.getByRole("button", { name: "닫기" }).click();

  // 깨끗한 컨텍스트(빈 IndexedDB) = 브라우저를 갈아탄 상황
  const fresh = await context.browser()!.newPage();
  await fresh.goto("/dashboard");
  await expect(fresh.getByText("아직 작품이 없어요")).toBeVisible();

  await fresh.getByRole("button", { name: "백업", exact: true }).click();
  const dialog = fresh.getByRole("dialog", { name: "백업 · 복원" });
  await dialog.getByLabel("백업 파일 선택").setInputFiles({
    name: "builbook-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backupText, "utf8"),
  });
  // 파일 내용 확인 화면 → 기본값(합치기)으로 복원
  await expect(dialog.getByText(/작품 1 · 문서/)).toBeVisible();
  await dialog.getByRole("button", { name: "복원 실행" }).click();

  await expect(fresh.getByText("복원될 작품")).toBeVisible();
  await fresh.close();
});

test("builbook 백업이 아닌 파일은 거부한다", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "백업", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "백업 · 복원" });
  await dialog.getByLabel("백업 파일 선택").setInputFiles({
    name: "not-a-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ hello: "world" }), "utf8"),
  });
  await expect(dialog.getByText("builbook 백업 파일이 아니에요.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "복원 실행" })).toHaveCount(0);
});

// 연표·점검·영감·관계도가 있던 때의 백업(2026-12에 뺀 기능). 화면은 없어도 기록은 잃지 않아야 한다.
const LEGACY_STORES = ["events", "terms", "ideas", "relations"] as const;

function readStores(page: Page, names: readonly string[]) {
  return page.evaluate(
    (stores) =>
      new Promise<Record<string, unknown[]>>((resolve, reject) => {
        const req = indexedDB.open("builbook");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(stores, "readonly");
          const out: Record<string, unknown[]> = {};
          for (const name of stores) {
            const all = tx.objectStore(name).getAll();
            all.onsuccess = () => (out[name] = all.result);
          }
          tx.oncomplete = () => {
            db.close();
            resolve(out);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [...names],
  );
}

test("뺀 기능의 기록이 든 옛 백업: 그대로 복원되고, 고쳐 써도 남고, 다시 백업되며, 작품을 지우면 함께 지워진다", async ({ page }) => {
  const ts = "2026-10-01T00:00:00.000Z";
  const project = {
    id: "p-old",
    title: "옛 작품",
    description: null,
    genre: "muhyeop",
    aiModel: "sonnet",
    relationLayout: { "d-old": { x: 10, y: 20 } },
    relationTypeColors: { 동맹: "green" },
    createdAt: ts,
    updatedAt: ts,
  };
  const record = (id: string) => ({ id, projectId: "p-old", text: `${id} 내용`, extra: { a: [1, 2] }, createdAt: ts, updatedAt: ts });
  const legacy = Object.fromEntries(LEGACY_STORES.map((s) => [s, [record(`${s}-1`)]]));

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "백업", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "백업 · 복원" });
  await dialog.getByLabel("백업 파일 선택").setInputFiles({
    name: "old-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: "builbook-backup", version: 1, exportedAt: ts, dbVersion: 8, data: { projects: [project], ...legacy } }),
      "utf8",
    ),
  });
  await dialog.getByRole("button", { name: "복원 실행" }).click();
  await expect(page.getByRole("heading", { name: "옛 작품" })).toBeVisible();
  expect(await readStores(page, ["projects", ...LEGACY_STORES])).toEqual({ projects: [project], ...legacy });

  // 제목을 고쳐 저장해도 모르는 필드가 남는다
  if (await dialog.isVisible()) await dialog.getByRole("button", { name: "닫기" }).click();
  await page.getByRole("heading", { name: "옛 작품" }).hover();
  await page.getByRole("button", { name: "작품 제목 바꾸기" }).click();
  await page.getByLabel("작품 제목", { exact: true }).fill("고친 작품");
  await page.getByLabel("작품 제목", { exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "고친 작품" })).toBeVisible();

  const again = JSON.parse(await exportBackup(page));
  expect(again.data.projects[0]).toEqual({ ...project, title: "고친 작품", updatedAt: expect.any(String) });
  for (const s of LEGACY_STORES) expect(again.data[s]).toEqual(legacy[s]);
  await page.getByRole("button", { name: "닫기" }).click();

  // 작품 삭제 → 딸린 기록도 비워진다
  await page.getByRole("heading", { name: "고친 작품" }).hover();
  await page.getByRole("button", { name: /삭제/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(page.getByText("아직 작품이 없어요")).toBeVisible();
  expect(await readStores(page, LEGACY_STORES)).toEqual(Object.fromEntries(LEGACY_STORES.map((s) => [s, []])));
});
