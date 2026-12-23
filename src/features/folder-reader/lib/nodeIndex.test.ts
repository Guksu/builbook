import { describe, it, expect } from "vitest";
import { createMemoryFolder } from "@shared/fs";
import { splitFrontmatter, firstHeading } from "./frontmatter";
import { buildFolderIndex, buildTree, entryFromMarkdown, findTarget, searchIndex } from "./nodeIndex";

const NODE = `---
id: char.somsatang
type: 인물
이름: 솜사탕
이미지: 이미지/char.somsatang.jpg
관계:
  - {대상: lore.spirit, 관계: 종족, 비고: 물의 정령}
---

# 솜사탕

물의 정령이다.
`;

describe("splitFrontmatter", () => {
  it("머리말과 본문을 나눈다", () => {
    const { data, body } = splitFrontmatter(NODE);
    expect(data?.id).toBe("char.somsatang");
    expect(data?.["관계"]).toEqual([{ 대상: "lore.spirit", 관계: "종족", 비고: "물의 정령" }]);
    expect(body.startsWith("\n# 솜사탕")).toBe(true);
  });
  it("머리말이 없으면 전체가 본문이다", () => {
    expect(splitFrontmatter("# 제목\n글")).toEqual({ data: null, body: "# 제목\n글" });
  });
  it("머리말을 읽지 못해도 내용을 숨기지 않는다", () => {
    const broken = "---\n이름: [닫지 않음\n---\n본문";
    expect(splitFrontmatter(broken)).toEqual({ data: null, body: broken });
  });
  it("줄 끝이 \\r\\n이어도 읽는다", () => {
    expect(splitFrontmatter("---\r\nid: a\r\n---\r\n본문").data).toEqual({ id: "a" });
  });
  it("본문의 첫 제목을 찾는다", () => {
    expect(firstHeading("글\n## 둘째 #\n")).toBe("둘째");
    expect(firstHeading("제목 없음")).toBeNull();
  });
});

describe("entryFromMarkdown", () => {
  it("머리말의 이름·id·분류를 쓴다", () => {
    expect(entryFromMarkdown("인물/솜사탕.md", NODE)).toEqual({
      path: "인물/솜사탕.md",
      title: "솜사탕",
      id: "char.somsatang",
      type: "인물",
    });
  });
  it("머리말이 없으면 첫 제목, 그것도 없으면 파일 이름을 쓴다", () => {
    expect(entryFromMarkdown("집필/하렌_편.md", "# 하렌 편\n글").title).toBe("하렌 편");
    expect(entryFromMarkdown("메모/낙서.md", "글만 있음").title).toBe("낙서");
  });
});

describe("buildFolderIndex", () => {
  const root = createMemoryFolder("소설", {
    "인물/솜사탕.md": NODE,
    "세계관/정령.md": "---\nid: lore.spirit\ntype: 세계관\n이름: 정령\n---\n본문",
    "이미지/char.somsatang.jpg": "그림",
    "README.md": "# 읽어 보기",
    ".git/config": "숨김",
    ".obsidian/app.json": "{}",
  });

  it("파일을 훑고 md의 머리말을 읽는다. 숨김 폴더는 뺀다", async () => {
    const index = await buildFolderIndex(root);
    expect(new Set(index.files)).toEqual(
      new Set(["README.md", "세계관/정령.md", "이미지/char.somsatang.jpg", "인물/솜사탕.md"]),
    );
    expect(index.byId.get("lore.spirit")?.path).toBe("세계관/정령.md");
    expect(index.byPath.get("README.md")?.title).toBe("읽어 보기");
  });

  it("id와 경로로 가리키는 파일을 찾는다", async () => {
    const index = await buildFolderIndex(root);
    expect(findTarget(index, "lore.spirit")).toBe("세계관/정령.md");
    expect(findTarget(index, "인물/솜사탕.md")).toBe("인물/솜사탕.md");
    expect(findTarget(index, "./이미지/char.somsatang.jpg")).toBe("이미지/char.somsatang.jpg");
    expect(findTarget(index, "없는 말")).toBeNull();
  });

  it("이름으로 찾는다 — 그 말로 시작하는 이름이 먼저", async () => {
    const index = await buildFolderIndex(root);
    expect(searchIndex(index, "솜").map((e) => e.title)).toEqual(["솜사탕"]);
    expect(searchIndex(index, "lore").map((e) => e.title)).toEqual(["정령"]);
    expect(searchIndex(index, "  ")).toEqual([]);
  });
});

describe("buildTree", () => {
  it("폴더를 먼저, 이름 차례로 놓는다", () => {
    const tree = buildTree(["원고/010.md", "원고/002.md", "README.md", "인물/솜사탕.md"]);
    expect(tree.map((n) => `${n.kind}:${n.name}`)).toEqual([
      "directory:원고",
      "directory:인물",
      "file:README.md",
    ]);
    expect(tree[0].children.map((n) => n.name)).toEqual(["002.md", "010.md"]);
    expect(tree[1].children[0].path).toBe("인물/솜사탕.md");
  });
});
