import { describe, expect, it } from "vitest";
import { isManuscript, kindLabel } from "./kinds";

describe("문서 종류", () => {
  it("종류마다 이름이 있다", () => {
    expect(kindLabel("episode")).toBe("회차");
    expect(kindLabel("character")).toBe("인물 카드");
    expect(kindLabel("setting")).toBe("설정 카드");
  });
  it("kind가 없거나 episode면 원고", () => {
    expect(isManuscript({})).toBe(true);
    expect(isManuscript({ kind: "episode" })).toBe(true);
    expect(isManuscript({ kind: "character" })).toBe(false);
    expect(isManuscript({ kind: "setting" })).toBe(false);
  });
});
