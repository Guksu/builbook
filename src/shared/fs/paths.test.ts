import { describe, it, expect } from "vitest";
import { basename, dirname, fileKind, isExternalHref, normalizePath, resolveHref } from "./paths";

describe("fileKind", () => {
  it("확장자로 종류를 가린다", () => {
    expect(fileKind("인물/솜사탕.md")).toBe("markdown");
    expect(fileKind("이미지/char.jpg")).toBe("image");
    expect(fileKind("이미지/char.PNG")).toBe("image");
    expect(fileKind("지도/대륙지도.html")).toBe("html");
    expect(fileKind("_graph/graph.json")).toBe("text");
    expect(fileKind("자료.pdf")).toBe("other");
    expect(fileKind("LICENSE")).toBe("other");
  });
});

describe("경로 다루기", () => {
  it("폴더와 이름을 나눈다", () => {
    expect(dirname("인물/솜사탕.md")).toBe("인물");
    expect(dirname("README.md")).toBe("");
    expect(basename("인물/솜사탕.md")).toBe("솜사탕");
    expect(basename(".gitignore")).toBe(".gitignore");
  });
  it("점 경로를 푼다. 뿌리 밖으로 나가면 null", () => {
    expect(normalizePath("a/./b/../c")).toBe("a/c");
    expect(normalizePath("../밖")).toBeNull();
    expect(normalizePath("a/../../밖")).toBeNull();
  });
});

describe("resolveHref", () => {
  it("문서가 있는 폴더를 기준으로 푼다", () => {
    expect(resolveHref("인물/솜사탕.md", "../이미지/char.jpg")).toBe("이미지/char.jpg");
    expect(resolveHref("인물/솜사탕.md", "하스텐.md")).toBe("인물/하스텐.md");
    expect(resolveHref("README.md", "세계관/종족.md")).toBe("세계관/종족.md");
  });
  it("/로 시작하면 뿌리를 기준으로 푼다", () => {
    expect(resolveHref("인물/솜사탕.md", "/세계관/종족.md")).toBe("세계관/종족.md");
  });
  it("닻과 질의는 떼고, % 표기는 푼다", () => {
    expect(resolveHref("a.md", "b.md#절")).toBe("b.md");
    expect(resolveHref("a.md", "%EC%9D%B8%EB%AC%BC/b.md?x=1")).toBe("인물/b.md");
  });
  it("바깥 주소, 문서 안 닻, 뿌리 밖은 null", () => {
    expect(resolveHref("a.md", "https://example.com")).toBeNull();
    expect(resolveHref("a.md", "mailto:a@example.com")).toBeNull();
    expect(resolveHref("a.md", "#절")).toBeNull();
    expect(resolveHref("a.md", "../밖.md")).toBeNull();
    expect(isExternalHref("//cdn.example.com/x.js")).toBe(true);
  });
});
