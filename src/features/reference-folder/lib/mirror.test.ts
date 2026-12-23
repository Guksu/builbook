import { describe, it, expect } from "vitest";
import { createMemoryFolder, readFolderText, type MirroredFile } from "@shared/fs";
import {
  applyMirror,
  assignFileNames,
  manuscriptBaseName,
  manuscriptText,
  planMirror,
  type MirrorDoc,
} from "./mirror";

const para = (text: string) =>
  text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" };
const body = (...lines: string[]) => ({ type: "doc", content: lines.map(para) });
const doc = (id: string, title: string, lines: string[], updatedAt = "2026-12-23T00:00:00.000Z"): MirrorDoc => ({
  id,
  title,
  content: body(...lines),
  updatedAt,
});

describe("manuscriptBaseName", () => {
  it("제목 앞의 숫자를 세 자리로 맞춘다", () => {
    expect(manuscriptBaseName("1화")).toBe("001");
    expect(manuscriptBaseName("12화 추격전")).toBe("012");
    expect(manuscriptBaseName("123화")).toBe("123");
    expect(manuscriptBaseName("1000화")).toBe("1000");
  });
  it("숫자가 없으면 제목을 쓰고 파일 이름에 못 쓰는 글자를 뺀다", () => {
    expect(manuscriptBaseName("프롤로그")).toBe("프롤로그");
    expect(manuscriptBaseName('외전: "그날"/밤')).toBe("외전 그날 밤");
    expect(manuscriptBaseName("  ")).toBe("제목 없음");
    expect(manuscriptBaseName("..숨김")).toBe("숨김");
  });
});

describe("assignFileNames", () => {
  it("같은 이름이 겹치면 뒤의 것에 번호를 붙인다", () => {
    const names = assignFileNames([doc("a", "1화", []), doc("b", "1화 다시", []), doc("c", "2화", [])]);
    expect([...names.values()]).toEqual(["001.md", "001-2.md", "002.md"]);
  });
});

describe("manuscriptText", () => {
  it("첫 줄은 제목, 본문은 문단 하나가 한 줄이고 빈 문단은 빈 줄이다", () => {
    expect(manuscriptText(doc("a", "1화", ["첫 줄.", "둘째 줄.", "", "넷째 줄."]))).toBe(
      "# 1화\n\n첫 줄.\n둘째 줄.\n\n넷째 줄.\n",
    );
  });
  it("본문 끝의 빈 줄은 뺀다", () => {
    expect(manuscriptText(doc("a", "1화", ["끝.", "", ""]))).toBe("# 1화\n\n끝.\n");
  });
});

describe("planMirror", () => {
  const record = (name: string, updatedAt: string): MirroredFile => ({ name, updatedAt, fileModified: 1 });

  it("처음에는 모든 문서를 쓴다", () => {
    const plan = planMirror([doc("a", "1화", ["가"]), doc("b", "2화", ["나"])], {});
    expect(plan.writes.map((w) => w.name)).toEqual(["001.md", "002.md"]);
    expect(plan.removes).toEqual([]);
  });
  it("고치지 않은 문서는 쓰지 않는다", () => {
    const a = doc("a", "1화", ["가"], "t1");
    const b = doc("b", "2화", ["나"], "t2");
    const plan = planMirror([a, b], { a: record("001.md", "t1"), b: record("002.md", "t-old") });
    expect(plan.writes.map((w) => w.docId)).toEqual(["b"]);
    expect(plan.unchanged).toEqual(["a"]);
  });
  it("제목이 바뀌면 새 이름으로 쓰고 옛 파일을 지운다", () => {
    const plan = planMirror([doc("a", "3화", ["가"], "t1")], { a: record("001.md", "t1") });
    expect(plan.writes.map((w) => w.name)).toEqual(["003.md"]);
    expect(plan.removes).toEqual(["001.md"]);
  });
  it("문서가 없어지면 그 파일을 지운다", () => {
    const plan = planMirror([], { a: record("001.md", "t1") });
    expect(plan.removes).toEqual(["001.md"]);
  });
  it("두 문서가 이름을 맞바꾸면 둘 다 쓰고 아무것도 지우지 않는다", () => {
    const plan = planMirror([doc("a", "2화", ["가"], "t1"), doc("b", "1화", ["나"], "t1")], {
      a: record("001.md", "t1"),
      b: record("002.md", "t1"),
    });
    expect(plan.writes.map((w) => w.name).sort()).toEqual(["001.md", "002.md"]);
    expect(plan.removes).toEqual([]);
  });
});

describe("applyMirror", () => {
  it("원고 폴더에 회차마다 파일을 쓴다", async () => {
    const root = createMemoryFolder("소설");
    const result = await applyMirror(root, [doc("a", "1화", ["가", "", "나"]), doc("b", "2화", ["다"])], {});
    expect(result.written).toEqual(["001.md", "002.md"]);
    expect(await readFolderText(root, "원고/001.md")).toBe("# 1화\n\n가\n\n나\n");
    expect(await readFolderText(root, "원고/002.md")).toBe("# 2화\n\n다\n");
    expect(Object.keys(result.mirrored)).toEqual(["a", "b"]);
  });

  it("고친 문서만 다시 쓴다", async () => {
    const root = createMemoryFolder("소설");
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1"), doc("b", "2화", ["나"], "t1")], {});
    const second = await applyMirror(
      root,
      [doc("a", "1화", ["가"], "t1"), doc("b", "2화", ["나 고침"], "t2")],
      first.mirrored,
    );
    expect(second.written).toEqual(["002.md"]);
    expect(await readFolderText(root, "원고/002.md")).toBe("# 2화\n\n나 고침\n");
  });

  it("제목을 바꾸면 옛 파일을 지우고 새 파일을 쓴다", async () => {
    const root = createMemoryFolder("소설");
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1")], {});
    const second = await applyMirror(root, [doc("a", "5화", ["가"], "t2")], first.mirrored);
    expect(second.removed).toEqual(["001.md"]);
    expect(await readFolderText(root, "원고/001.md")).toBeNull();
    expect(await readFolderText(root, "원고/005.md")).toBe("# 5화\n\n가\n");
  });

  it("문서를 지우면 그 파일도 지운다", async () => {
    const root = createMemoryFolder("소설");
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1")], {});
    const second = await applyMirror(root, [], first.mirrored);
    expect(second.removed).toEqual(["001.md"]);
    expect(await readFolderText(root, "원고/001.md")).toBeNull();
  });

  it("우리가 쓰지 않은 파일이 이미 있으면 덮어쓰지 않는다", async () => {
    const root = createMemoryFolder("소설", { "원고/001.md": "손으로 쓴 원고" });
    const result = await applyMirror(root, [doc("a", "1화", ["가"])], {});
    expect(result.conflicts).toEqual(["001.md"]);
    expect(result.written).toEqual([]);
    expect(await readFolderText(root, "원고/001.md")).toBe("손으로 쓴 원고");
  });

  it("이미 있는 파일의 내용이 같으면 쓰지 않고 우리 파일로 적어 둔다", async () => {
    const root = createMemoryFolder("소설", { "원고/001.md": "# 1화\n\n가\n" });
    const result = await applyMirror(root, [doc("a", "1화", ["가"])], {});
    expect(result.conflicts).toEqual([]);
    expect(result.written).toEqual([]);
    expect(result.mirrored.a.name).toBe("001.md");
  });

  it("우리가 쓴 뒤에 밖에서 고친 파일은 덮어쓰지 않는다", async () => {
    const root = createMemoryFolder("소설");
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1")], {});
    root.put("원고/001.md", "다른 프로그램에서 고친 글");
    const second = await applyMirror(root, [doc("a", "1화", ["가 고침"], "t2")], first.mirrored);
    expect(second.conflicts).toEqual(["001.md"]);
    expect(await readFolderText(root, "원고/001.md")).toBe("다른 프로그램에서 고친 글");
    // 기록은 그대로라 다음에도 다시 견준다.
    expect(second.mirrored.a.updatedAt).toBe("t1");
  });

  it("우리가 쓴 뒤에 밖에서 고친 파일은 문서를 지워도 지우지 않는다", async () => {
    const root = createMemoryFolder("소설");
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1")], {});
    root.put("원고/001.md", "다른 프로그램에서 고친 글");
    const second = await applyMirror(root, [], first.mirrored);
    expect(second.removed).toEqual([]);
    expect(second.conflicts).toEqual(["001.md"]);
    expect(await readFolderText(root, "원고/001.md")).toBe("다른 프로그램에서 고친 글");
  });

  it("덮어쓰기를 고르면 그런 파일도 쓴다", async () => {
    const root = createMemoryFolder("소설", { "원고/001.md": "손으로 쓴 원고" });
    const result = await applyMirror(root, [doc("a", "1화", ["가"])], {}, { overwrite: true });
    expect(result.conflicts).toEqual([]);
    expect(await readFolderText(root, "원고/001.md")).toBe("# 1화\n\n가\n");
  });

  it("원고 폴더 밖의 파일은 건드리지 않는다", async () => {
    const root = createMemoryFolder("소설", { "인물/솜사탕.md": "설정", "원고/메모.md": "메모" });
    const first = await applyMirror(root, [doc("a", "1화", ["가"], "t1")], {});
    await applyMirror(root, [], first.mirrored);
    expect(await readFolderText(root, "인물/솜사탕.md")).toBe("설정");
    expect(await readFolderText(root, "원고/메모.md")).toBe("메모");
  });
});
