import { test, expect, type Page } from "@playwright/test";

// 참고 패널(2026-12) — 작품에 컴퓨터의 폴더를 잇고, 그 안의 설정 문서(md)·그림·지도(html)를 본문 옆에서 읽는다.
// 켜 두면 저장할 때 원고를 그 폴더의 원고/NNN.md로도 쓴다.
//
// 폴더 고르기 창은 자동으로 누를 수 없어서, 브라우저 안 저장소(OPFS)의 폴더를 돌려주게 바꿔 둔다.
// OPFS의 폴더도 컴퓨터 폴더와 같은 핸들이라 읽기·쓰기·기억하기가 같은 길로 간다.

// 1x1 PNG
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const SOMSATANG = `---
id: char.somsatang
type: 인물
이름: 솜사탕
이미지: 이미지/char.somsatang.png
관계:
  - {대상: lore.spirit, 관계: 종족, 비고: 물의 정령}
---

# 솜사탕

물의 정령이다. 임무는 \`임무/호수.md\`에 적었다.

![호숫가의 솜사탕](../이미지/char.somsatang.png)

| 나이 | 속성 |
| --- | --- |
| 알 수 없음 | 물 |
`;

const FILES: Record<string, string | { base64: string }> = {
  "README.md": "# 읽어 보기\n\n[솜사탕](인물/솜사탕.md) 문서부터 본다.",
  "인물/솜사탕.md": SOMSATANG,
  "세계관/정령.md": "---\nid: lore.spirit\ntype: 세계관\n이름: 정령\n---\n\n# 정령\n\n마력이 뭉쳐 생긴 존재.",
  "임무/호수.md": "---\nid: mission.lake\ntype: 임무\n이름: 호수의 골렘\n---\n\n호수에서 골렘을 잡는다.",
  "이미지/char.somsatang.png": { base64: PNG },
  ".git/config": "숨김 폴더",
  "지도/지도.html": `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="map.css">
</head><body>
<h1 id="title"></h1>
<p id="storage"></p>
<p id="picture">그림 읽는 중</p>
<p id="where">첫째</p>
<a href="#둘째">둘째로</a>
<a href="../인물/솜사탕.md">원본 파일</a>
<div id="html-picture"></div>
<script src="../_data/data.js"></script>
<script src="map.js"></script>
</body></html>`,
  "지도/map.css": "#title { color: rgb(1, 2, 3); }",
  "_data/data.js": "window.MAP_DATA = { title: '대륙 지도' };",
  "지도/map.js": `
document.getElementById('title').textContent = window.MAP_DATA.title;
try { localStorage.getItem('x'); document.getElementById('storage').textContent = '저장소 열림'; }
catch (e) { document.getElementById('storage').textContent = '저장소 막힘'; }
var img = document.createElement('img');
img.addEventListener('load', function () { document.getElementById('picture').textContent = '그림 읽음 ' + img.naturalWidth; });
img.addEventListener('error', function () { document.getElementById('picture').textContent = '그림 실패'; });
img.src = '../이미지/char.somsatang.png';
document.body.appendChild(img);
document.getElementById('html-picture').innerHTML = '<img id="second" alt="둘째 그림" src="../이미지/char.somsatang.png">';
window.addEventListener('hashchange', function () {
  document.getElementById('where').textContent = decodeURIComponent(location.hash.slice(1));
});
`,
};

/** 폴더 고르기 창 대신 OPFS의 '소설' 폴더를 돌려준다. 처음 한 번 files로 채운다. */
async function stubFolderPicker(page: Page, files: Record<string, string | { base64: string }> = FILES) {
  await page.addInitScript((files) => {
    const fill = async (dir: FileSystemDirectoryHandle) => {
      for (const [path, content] of Object.entries(files)) {
        const parts = path.split("/");
        const name = parts.pop()!;
        let cur = dir;
        for (const part of parts) cur = await cur.getDirectoryHandle(part, { create: true });
        const writable = await (await cur.getFileHandle(name, { create: true })).createWritable();
        if (typeof content === "string") await writable.write(content);
        else await writable.write(Uint8Array.from(atob(content.base64), (c) => c.charCodeAt(0)));
        await writable.close();
      }
    };
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => {
        const root = await navigator.storage.getDirectory();
        let dir: FileSystemDirectoryHandle;
        try {
          dir = await root.getDirectoryHandle("소설");
        } catch {
          dir = await root.getDirectoryHandle("소설", { create: true });
          await fill(dir);
        }
        return dir;
      };
  }, files);
}

/** 이은 폴더(OPFS의 '소설')에 있는 파일의 글. 없으면 null. */
const readFolderFile = (page: Page, path: string) =>
  page.evaluate(async (path) => {
    try {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("소설");
      const parts = path.split("/");
      const name = parts.pop()!;
      for (const part of parts) dir = await dir.getDirectoryHandle(part);
      return await (await (await dir.getFileHandle(name)).getFile()).text();
    } catch {
      return null;
    }
  }, path);

async function createProjectAndOpen(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "첫 작품 만들기" }).click();
  await page.getByPlaceholder(/회귀한 검사/).fill("참고 패널 테스트");
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/.+/);
  await expect(page.locator("main .prose-editor")).toBeVisible();
}

const editor = (page: Page) => page.locator("main .prose-editor");
const panel = (page: Page) => page.getByRole("region", { name: "참고", exact: true });

async function openPanelAndLink(page: Page) {
  await page.getByRole("button", { name: "참고", exact: true }).click();
  await panel(page).getByRole("button", { name: "폴더 잇기" }).click();
  await expect(panel(page).getByRole("list", { name: "폴더의 파일" })).toBeVisible();
}

async function openSomsatang(page: Page) {
  await panel(page).getByRole("button", { name: /^인물/ }).click();
  await panel(page).getByRole("button", { name: "솜사탕", exact: true }).click();
  await expect(panel(page).getByRole("heading", { name: "솜사탕", level: 1 })).toBeVisible();
}

test("폴더를 이으면 파일 나무가 보이고, 숨김 폴더는 빠진다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await page.getByRole("button", { name: "참고", exact: true }).click();
  await expect(panel(page)).toContainText("컴퓨터의 폴더를 이으면");
  await panel(page).getByRole("button", { name: "폴더 잇기" }).click();

  const tree = panel(page).getByRole("list", { name: "폴더의 파일" });
  for (const name of ["인물", "세계관", "임무", "이미지", "지도"]) {
    await expect(tree.getByRole("button", { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  await expect(tree.getByRole("button", { name: "README", exact: true })).toBeVisible();
  await expect(tree).not.toContainText(".git");
  // 본문은 그대로 옆에 있다.
  await expect(editor(page)).toBeVisible();
});

test("문서를 열면 머리말·관계·본문·그림이 보이고, 가리키는 문서로 넘어간다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);
  await openSomsatang(page);

  const doc = panel(page).locator("article");
  // 머리말은 표로
  await expect(doc.getByRole("table", { name: "머리말" })).toContainText("char.somsatang");
  await expect(doc.getByRole("table", { name: "머리말" })).toContainText("인물");
  // 본문의 표
  await expect(doc.getByRole("cell", { name: "알 수 없음" })).toBeVisible();
  // 그림 둘(머리말의 이미지, 본문의 그림)이 폴더에서 읽혀 뜬다
  const images = doc.locator("img");
  await expect(images).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect
      .poll(() => images.nth(i).evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(1);
  }

  // 관계의 대상(id)이 그 문서의 이름으로 보이고, 누르면 그 문서가 열린다
  await doc.getByRole("region", { name: "관계" }).getByRole("button", { name: "정령" }).click();
  await expect(panel(page).getByRole("heading", { name: "정령", level: 1 })).toBeVisible();

  // 뒤로 → 솜사탕, 본문에 백틱으로 적은 경로를 누르면 그 문서로
  await panel(page).getByRole("button", { name: "뒤로" }).click();
  await expect(panel(page).getByRole("heading", { name: "솜사탕", level: 1 })).toBeVisible();
  await panel(page).locator("article").getByRole("button", { name: "임무/호수.md" }).click();
  await expect(panel(page).locator("article")).toContainText("호수에서 골렘을 잡는다.");

  // 목록으로 돌아가 README의 링크로도 연다
  await panel(page).getByRole("button", { name: "목록" }).click();
  await panel(page).getByRole("button", { name: "README", exact: true }).click();
  await panel(page).locator("article").getByRole("button", { name: "솜사탕" }).click();
  await expect(panel(page).getByRole("heading", { name: "솜사탕", level: 1 })).toBeVisible();
});

test("이름이나 id로 찾아 연다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);

  const find = panel(page).getByRole("textbox", { name: "참고 문서 찾기" });
  await find.fill("솜");
  const results = panel(page).getByRole("list", { name: "찾은 문서" });
  await expect(results.getByRole("button")).toHaveCount(1);
  await expect(results).toContainText("인물 · 인물/솜사탕.md");

  await find.fill("mission");
  await results.getByRole("button", { name: /호수의 골렘/ }).click();
  await expect(panel(page).locator("article")).toContainText("호수에서 골렘을 잡는다.");

  await find.fill("없는이름");
  await expect(panel(page)).toContainText("찾은 문서가 없어요");
});

test("그림을 누르면 크게 보고 Esc로 닫는다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);
  await openSomsatang(page);

  await panel(page).getByRole("button", { name: "호숫가의 솜사탕 크게 보기" }).click();
  const zoom = page.getByRole("dialog", { name: "호숫가의 솜사탕 크게 보기" });
  await expect(zoom).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(zoom).toHaveCount(0);
});

test("다시 들어와도 이은 폴더와 보던 문서가 남는다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);
  await openSomsatang(page);

  await page.reload();
  await expect(panel(page).getByRole("heading", { name: "솜사탕", level: 1 })).toBeVisible();
  // 잇기를 끊으면 처음 화면으로 돌아간다
  await panel(page).getByRole("button", { name: "폴더 메뉴" }).click();
  await page.getByRole("menuitem", { name: "잇기 끊기" }).click();
  await expect(panel(page).getByRole("button", { name: "폴더 잇기" })).toBeVisible();
});

test("단축키로 열고 닫고, 손잡이로 너비를 바꾼다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await page.keyboard.press("ControlOrMeta+Shift+Digit4");
  await expect(panel(page)).toBeVisible();

  const handle = page.getByRole("separator", { name: "참고 패널 너비" });
  await expect(handle).toHaveAttribute("aria-valuenow", "420");
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", "468");
  await page.reload();
  await expect(page.getByRole("separator", { name: "참고 패널 너비" })).toHaveAttribute("aria-valuenow", "468");

  await page.keyboard.press("ControlOrMeta+Shift+Digit4");
  await expect(panel(page)).toHaveCount(0);
  // 인스펙터 번호는 그대로 3이다
  await page.keyboard.press("ControlOrMeta+Shift+Digit3");
  await expect(page.getByRole("tablist", { name: "인스펙터 탭" })).toBeVisible();
});

test("폴더를 열 수 없는 브라우저에서는 그렇다고 알린다", async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  await createProjectAndOpen(page);
  await page.getByRole("button", { name: "참고", exact: true }).click();
  await expect(panel(page)).toContainText("이 브라우저는 컴퓨터의 폴더를 열지 못해요");
  await expect(panel(page).getByRole("button", { name: "폴더 잇기" })).toHaveCount(0);
});

test("html 파일은 옆의 css·js와 그림까지 읽어 틀 안에 띄운다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);
  await panel(page).getByRole("button", { name: /^지도/ }).click();
  await panel(page).getByRole("button", { name: "지도.html", exact: true }).click();

  const frame = page.frameLocator('iframe[title="지도"]');
  // 다른 폴더의 js(../_data/data.js)와 옆의 js가 돌았다
  await expect(frame.locator("#title")).toHaveText("대륙 지도");
  // 옆의 css가 먹었다
  await expect(frame.locator("#title")).toHaveCSS("color", "rgb(1, 2, 3)");
  // 스크립트가 넣은 그림과 글(innerHTML)로 넣은 그림 둘 다 폴더에서 읽혔다
  await expect(frame.locator("#picture")).toHaveText("그림 읽음 1");
  await expect
    .poll(() => frame.locator("#second").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBe(1);
  // 문서 안의 주소(#…)로 화면을 바꾸는 문서도 그대로 돈다
  await frame.getByRole("link", { name: "둘째로" }).click();
  await expect(frame.locator("#where")).toHaveText("둘째");
  // 틀 안의 스크립트는 builbook의 저장소에 닿지 못한다
  await expect(frame.locator("#storage")).toHaveText("저장소 막힘");
  await expect(page.locator('iframe[title="지도"]')).toHaveAttribute("sandbox", "allow-scripts");

  // 폴더의 다른 파일로 가는 링크를 누르면 패널이 그 파일을 열고, 뒤로 가면 지도로 돌아온다
  await frame.getByRole("link", { name: "원본 파일" }).click();
  await expect(panel(page).getByRole("heading", { name: "솜사탕", level: 1 })).toBeVisible();
  await panel(page).getByRole("button", { name: "뒤로" }).click();
  await expect(frame.locator("#title")).toHaveText("대륙 지도");
});

test("원고 쓰기를 켜면 저장할 때 회차가 폴더의 원고/001.md로도 쓰인다", async ({ page }) => {
  await stubFolderPicker(page);
  await createProjectAndOpen(page);
  await openPanelAndLink(page);

  await panel(page).getByRole("button", { name: "폴더 메뉴" }).click();
  await page.getByRole("menuitemcheckbox", { name: "원고를 이 폴더에도 쓰기" }).click();
  const confirm = page.getByRole("dialog", { name: "원고를 이 폴더에도 쓸까요?" });
  await expect(confirm).toContainText("소설/원고");
  await confirm.getByRole("button", { name: "켜기" }).click();
  await expect(panel(page).getByRole("status", { name: "원고 쓰기 상태" })).toContainText(
    "원고를 ‘원고’ 폴더에도 쓰고 있어요",
  );

  await editor(page).click();
  await page.keyboard.type("첫 줄.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("둘째 줄.");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("넷째 줄.");
  // 연재처에 붙일 때와 같은 줄로 쓰인다
  await expect.poll(() => readFolderFile(page, "원고/001.md"), { timeout: 10_000 }).toBe(
    "# 1화\n\n첫 줄.\n둘째 줄.\n\n넷째 줄.\n",
  );

  // 고치면 파일도 따라 바뀐다
  await page.keyboard.press("Enter");
  await page.keyboard.type("다섯째 줄.");
  await expect.poll(() => readFolderFile(page, "원고/001.md"), { timeout: 10_000 }).toBe(
    "# 1화\n\n첫 줄.\n둘째 줄.\n\n넷째 줄.\n다섯째 줄.\n",
  );

  // 새 회차는 새 파일로
  await page.getByRole("button", { name: "새 문서" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => readFolderFile(page, "원고/002.md"), { timeout: 10_000 }).toBe("# 2화\n\n\n");

  // 설정 문서는 그대로다
  expect(await readFolderFile(page, "인물/솜사탕.md")).toBe(SOMSATANG);

  // 다시 들어와도 켜져 있다
  await page.reload();
  await expect(panel(page).getByRole("status", { name: "원고 쓰기 상태" })).toBeVisible();

  // 끄면 더 쓰지 않는다(쓴 파일은 남는다)
  await panel(page).getByRole("button", { name: "폴더 메뉴" }).click();
  await page.getByRole("menuitemcheckbox", { name: "원고를 이 폴더에도 쓰기" }).click();
  await expect(panel(page).getByRole("status", { name: "원고 쓰기 상태" })).toHaveCount(0);
  expect(await readFolderFile(page, "원고/001.md")).toContain("다섯째 줄.");
});

test("폴더에 이미 있던 원고 파일은 묻지 않고 덮어쓰지 않는다", async ({ page }) => {
  await stubFolderPicker(page, { ...FILES, "원고/001.md": "손으로 쓴 1화" });
  await createProjectAndOpen(page);
  await editor(page).click();
  await page.keyboard.type("브라우저에서 쓴 글.");
  await openPanelAndLink(page);

  await panel(page).getByRole("button", { name: "폴더 메뉴" }).click();
  await page.getByRole("menuitemcheckbox", { name: "원고를 이 폴더에도 쓰기" }).click();
  await page.getByRole("dialog", { name: "원고를 이 폴더에도 쓸까요?" }).getByRole("button", { name: "켜기" }).click();

  const status = panel(page).getByRole("status", { name: "원고 쓰기 상태" });
  await expect(status).toContainText("쓰지 않은 파일 1개: 001.md");
  expect(await readFolderFile(page, "원고/001.md")).toBe("손으로 쓴 1화");

  await status.getByRole("button", { name: "브라우저의 원고로 덮어쓰기" }).click();
  await expect.poll(() => readFolderFile(page, "원고/001.md")).toBe("# 1화\n\n브라우저에서 쓴 글.\n");
  await expect(status).not.toContainText("쓰지 않은 파일");
});
