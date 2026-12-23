import { test, expect, type BrowserContext, type Page } from "@playwright/test";

// 연재처에 붙여 넣기 — 줄이 달라지지 않는가(2026-12).
//
// 문피아·노벨피아의 실제 글쓰기 창은 로그인해야 열려서 테스트에 쓰지 않는다. 대신 입력창의 세 가지 꼴
// (textarea, 줄마다 div를 만드는 편집 영역, 줄마다 p를 만드는 편집 영역)을 만들어 두고
// "builbook에서 복사해 붙인 결과"가 "그 입력창에 같은 글을 직접 친 결과"와 같은지 본다.
// 반대 방향(다른 프로그램에서 복사해 builbook에 붙이기)은 그 프로그램이 클립보드에 넣는 HTML을 흉내 내어 본다.

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const LINES = ["첫 줄.", "둘째 줄.", "", "넷째 줄.", "", "", "일곱째 줄."];

const TARGET_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>붙여 넣을 곳</title>
<style>
  textarea, [contenteditable] { display: block; width: 600px; min-height: 160px; border: 1px solid #999; margin: 8px 0; font: 16px/1.6 sans-serif; }
  #ce-p p { margin: 0 0 1em; }
</style></head><body>
<textarea id="ta" aria-label="textarea"></textarea>
<div id="ce-div" contenteditable="true" aria-label="div 편집 영역"></div>
<div id="ce-p" contenteditable="true" aria-label="p 편집 영역"><p><br></p></div>
<script>
  window.__pastes = [];
  document.addEventListener("paste", (e) => {
    const d = e.clipboardData;
    window.__pastes.push({ types: [...d.types], plain: d.getData("text/plain"), html: d.getData("text/html") });
  }, true);
</script></body></html>`;

const TARGETS = ["ta", "ce-div", "ce-p"] as const;
type TargetId = (typeof TARGETS)[number];

interface PasteRecord {
  types: string[];
  plain: string;
  html: string;
}

async function createProjectAndOpen(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "첫 작품 만들기" }).click();
  await page.getByPlaceholder(/회귀한 검사/).fill("붙여넣기 테스트");
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/.+/);
  await expect(page.locator("main .prose-editor")).toBeVisible();
}

const editor = (page: Page) => page.locator("main .prose-editor");

/** 줄마다 Enter로 나눠 친다 — 빈 문자열은 빈 줄. */
async function typeLines(page: Page, lines: readonly string[]) {
  for (const [i, line] of lines.entries()) {
    if (i) await page.keyboard.press("Enter");
    if (line) await page.keyboard.type(line);
  }
}

async function copyAll(page: Page) {
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
}

async function clipboardText(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

/** 다른 프로그램이 하듯 평문과 HTML을 함께 클립보드에 넣는다. */
async function writeClipboard(page: Page, plain: string, html: string) {
  await page.evaluate(
    async ({ plain, html }) => {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([plain], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        }),
      ]);
    },
    { plain, html },
  );
}

/** 연재처 입력창을 흉내 낸 페이지를 같은 브라우저에 연다(클립보드를 같이 쓴다). */
async function openTarget(context: BrowserContext) {
  const target = await context.newPage();
  await target.route("**/__paste-target", (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: TARGET_HTML }),
  );
  await target.goto("/__paste-target");
  await target.bringToFront();
  return target;
}

/** 입력창에 보이는 글 — textarea는 값, 편집 영역은 화면에 보이는 줄. */
async function readTarget(target: Page, id: TargetId) {
  return target.locator(`#${id}`).evaluate((el) => (el instanceof HTMLTextAreaElement ? el.value : el.innerText));
}

async function resetTarget(target: Page, id: TargetId) {
  await target.locator(`#${id}`).evaluate((el) => {
    if (el instanceof HTMLTextAreaElement) el.value = "";
    else el.innerHTML = el.id === "ce-p" ? "<p><br></p>" : "";
  });
}

/** 본문에 들어 있는 블록 — 태그, 글, 문단 안의 강제 줄바꿈 수. */
async function editorBlocks(page: Page) {
  return editor(page).evaluate((el) =>
    [...el.children].map((c) => ({
      tag: c.tagName.toLowerCase(),
      text: c.textContent ?? "",
      hardBreaks: c.querySelectorAll("br:not(.ProseMirror-trailingBreak)").length,
    })),
  );
}

test("복사해 붙인 글은 입력창에 직접 친 글과 줄이 같다(textarea·div·p 입력창)", async ({ page, context }) => {
  await createProjectAndOpen(page);
  await editor(page).click();
  await typeLines(page, LINES);
  await copyAll(page);

  const target = await openTarget(context);
  for (const id of TARGETS) {
    await target.locator(`#${id}`).click();
    await typeLines(target, LINES);
    const typed = await readTarget(target, id);

    await resetTarget(target, id);
    await target.locator(`#${id}`).click();
    await target.keyboard.press("ControlOrMeta+v");
    const pasted = await readTarget(target, id);

    expect(pasted, `${id}: 붙인 글 = 직접 친 글`).toBe(typed);
  }
  // textarea는 줄바꿈 글자를 그대로 가지므로 친 줄과 바로 견준다.
  expect(await readTarget(target, "ta")).toBe(LINES.join("\n"));
});

test("밖으로는 글자와 줄바꿈만 나간다 — HTML이 없고, 굵게 한 글도 글자만 나간다", async ({ page, context }) => {
  await createProjectAndOpen(page);
  await editor(page).click();
  await page.keyboard.type("굵은 글");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor(page).locator("strong")).toHaveText("굵은 글");
  await page.keyboard.press("ControlOrMeta+c");

  const target = await openTarget(context);
  await target.locator("#ce-p").click();
  await target.keyboard.press("ControlOrMeta+v");
  const pastes = await target.evaluate(() => (window as unknown as { __pastes: PasteRecord[] }).__pastes);
  expect(pastes).toHaveLength(1);
  expect(pastes[0].types).not.toContain("text/html");
  expect(pastes[0].html).toBe("");
  expect(pastes[0].plain).toBe("굵은 글");
  await expect(target.locator("#ce-p b, #ce-p strong")).toHaveCount(0);
});

test("잘라내도 같은 줄 규칙으로 클립보드에 들어가고 본문에서는 지워진다", async ({ page }) => {
  await createProjectAndOpen(page);
  await editor(page).click();
  await typeLines(page, LINES);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+x");
  expect(await clipboardText(page)).toBe(LINES.join("\n"));
  await expect(editor(page)).toHaveText("");
});

// 줄 앞머리나 낱말을 감싼 기호 — 전에는 목록·제목·인용·구분선·굵게로 바뀌면서 기호가 붙는 글에서 빠졌다.
const SYMBOL_CASES: { name: string; lines: string[] }[] = [
  { name: "줄표 대사", lines: ["- 뭐라고?", "- 지지직."] },
  { name: "줄표 세 개", lines: ["지문이다.", "---", "다음 장면."] },
  { name: "별표 세 개", lines: ["지문이다.", "*** ", "다음 장면."] },
  { name: "띄운 별표", lines: ["지문이다.", "* * *", "다음 장면."] },
  { name: "번호", lines: ["1. 첫째", "2. 둘째"] },
  { name: "꺾쇠와 샵", lines: ["> 인용한 말", "# 제목처럼 쓴 줄"] },
  { name: "낱말을 감싼 기호", lines: ["그는 **분명히** 말했다.", "그는 *조용히* 말했다.", "~~지운 말~~ 과 `코드` 표기."] },
  { name: "괄호 표기", lines: ["[시스템: 레벨이 올랐습니다.]", "<상태창>", "『기록 일지』"] },
];

for (const { name, lines } of SYMBOL_CASES) {
  test(`기호를 쳐도 서식으로 바뀌지 않고 친 그대로 나간다 — ${name}`, async ({ page }) => {
    await createProjectAndOpen(page);
    await editor(page).click();
    await typeLines(page, lines);
    // 전부 보통 문단으로 남는다.
    await expect(editor(page).locator("ul, ol, h1, h2, h3, blockquote, hr, strong, em, s, code")).toHaveCount(0);
    await expect(editor(page).locator("p")).toHaveCount(lines.length);
    await copyAll(page);
    expect(await clipboardText(page)).toBe(lines.join("\n"));
  });
}

test("기호가 든 글을 붙여도 서식으로 바뀌지 않는다", async ({ page }) => {
  await createProjectAndOpen(page);
  const text = "그는 **분명히** 말했다.\n- 뭐라고?\n---\n*조용히* 끝났다.";
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(editor(page).locator("ul, ol, hr, strong, em")).toHaveCount(0);
  await copyAll(page);
  expect(await clipboardText(page)).toBe(text);
});

// 다른 프로그램은 평문과 HTML을 같이 넣는다. HTML을 읽으면 빈 줄이 프로그램마다 다르게 들어왔다:
// VS Code·구글 문서는 빈 줄 하나가 두 개가 됐고, 웹 페이지의 <p>는 평문에 있던 빈 줄이 사라졌다.
const OUTSIDE_SOURCES: { name: string; plain: string; html: string }[] = [
  {
    name: "VS Code",
    plain: "가\n나\n\n다",
    html: `<div style="color: #cccccc;background-color: #1f1f1f;font-family: Menlo, Monaco, 'Courier New', monospace;font-size: 12px;line-height: 18px;white-space: pre;"><div><span style="color: #cccccc;">가</span></div><div><span style="color: #cccccc;">나</span></div><br><div><span style="color: #cccccc;">다</span></div></div>`,
  },
  {
    name: "구글 문서",
    plain: "가\n나\n\n다",
    html: `<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"><span style="font-size:11pt;">가</span></p><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"><span style="font-size:11pt;">나</span></p><br /><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"><span style="font-size:11pt;">다</span></p></b>`,
  },
  {
    name: "워드·한글",
    plain: "가\n나\n\n다",
    html: `<p class="MsoNormal"><span lang="KO">가</span></p><p class="MsoNormal"><span lang="KO">나</span></p><p class="MsoNormal"><span lang="KO">&nbsp;</span></p><p class="MsoNormal"><span lang="KO">다</span></p>`,
  },
  {
    name: "문단 사이를 띄운 웹 페이지(p)",
    plain: "가\n\n나\n\n다",
    html: `<p>가</p><p>나</p><p>다</p>`,
  },
  {
    name: "줄바꿈으로 나눈 웹 페이지(br)",
    plain: "가\n나\n\n다",
    html: `<div>가<br>나<br><br>다</div>`,
  },
  {
    name: "굵은 글이 든 웹 페이지",
    plain: "그는 분명히 말했다.\n끝.",
    html: `<p>그는 <b>분명히</b> 말했다.</p><p>끝.</p>`,
  },
];

for (const source of OUTSIDE_SOURCES) {
  test(`밖에서 복사한 글은 평문의 줄 그대로 들어온다 — ${source.name}`, async ({ page }) => {
    await createProjectAndOpen(page);
    await writeClipboard(page, source.plain, source.html);
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+v");

    // 줄 하나 = 문단 하나, 문단 안에 강제 줄바꿈이 없다.
    const lines = source.plain.split("\n");
    const blocks = await editorBlocks(page);
    expect(blocks.map((b) => b.tag)).toEqual(lines.map(() => "p"));
    expect(blocks.map((b) => b.text)).toEqual(lines);
    expect(blocks.every((b) => b.hardBreaks === 0)).toBe(true);

    // 다시 복사하면 들어온 평문과 같다(붙였다가 연재처로 옮겨도 줄이 그대로).
    await copyAll(page);
    expect(await clipboardText(page)).toBe(source.plain);
  });
}

test("회차 한 편 분량을 붙였다가 다시 복사해 textarea에 붙여도 글자 하나 달라지지 않는다", async ({ page, context }) => {
  // 5,500자 안팎 — 대사와 지문, 빈 줄이 섞인 글.
  const chapter: string[] = [];
  for (let i = 1; chapter.join("\n").length < 5500; i++) {
    chapter.push(`${i}번째 지문이다. 그는 고개를 들어 하늘을 보았고, 한참 동안 아무 말도 하지 않았다.`);
    chapter.push(`"${i}번째 대사야. 들려?"`);
    if (i % 3 === 0) chapter.push("");
    if (i % 10 === 0) chapter.push("", "* * *", "");
  }
  const text = chapter.join("\n");

  await createProjectAndOpen(page);
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(editor(page).locator("p")).toHaveCount(chapter.length);
  await copyAll(page);

  const target = await openTarget(context);
  await target.locator("#ta").click();
  await target.keyboard.press("ControlOrMeta+v");
  expect(await readTarget(target, "ta")).toBe(text);
});

test("독자 뷰는 빈 줄을 남기고, 골라서 복사하면 본문을 복사한 것과 같은 글이 나온다", async ({ page }) => {
  await createProjectAndOpen(page);
  await editor(page).click();
  await typeLines(page, LINES);
  await copyAll(page);
  const fromEditor = await clipboardText(page);
  await expect(page.getByText("저장됨")).toBeVisible();

  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "미리보기" }).click();
  const article = page.getByRole("article", { name: "독자 뷰 본문" });
  await expect(article).toContainText("일곱째 줄.");
  // 줄 수가 본문과 같다(빈 줄 포함).
  await expect(article.locator("> div")).toHaveCount(LINES.length);

  await article.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.keyboard.press("ControlOrMeta+c");
  expect(await clipboardText(page)).toBe(fromEditor);
});

test("연속 보기에서 복사해도 같은 줄 규칙이고, 기호도 그대로 남는다", async ({ page }) => {
  await createProjectAndOpen(page);
  const tree = page.getByRole("tree", { name: "문서 트리" });
  const nameInput = page.getByRole("textbox", { name: "이름" });
  await page.getByRole("button", { name: "새 폴더" }).click();
  await nameInput.fill("1부");
  await nameInput.press("Enter");
  await expect(nameInput).toHaveCount(0);
  await tree.getByRole("treeitem", { name: "1부" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "새 문서" }).click();
  await nameInput.fill("프롤로그");
  await nameInput.press("Enter");
  await expect(nameInput).toHaveCount(0);

  await tree.getByRole("treeitem", { name: "1부" }).click();
  const section = page.getByRole("region", { name: "프롤로그 구획" }).locator(".prose-editor");
  await section.click();
  const lines = ["- 들려?", "", "---", "둘째 장면."];
  await typeLines(page, lines);
  await expect(section.locator("ul, hr")).toHaveCount(0);
  await copyAll(page);
  expect(await clipboardText(page)).toBe(lines.join("\n"));
});
