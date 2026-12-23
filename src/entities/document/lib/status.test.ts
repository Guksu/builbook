import { describe, expect, it } from "vitest";
import { docStatusLabel, nextStatus, normalizeStatus } from "./status";

describe("상태 순환", () => {
  it("초고 → 퇴고 → 완료 → 초고", () => {
    expect(nextStatus("draft")).toBe("revise");
    expect(nextStatus("revise")).toBe("done");
    expect(nextStatus("done")).toBe("draft");
  });

  it("미설정·이상한 값은 초고로 본다", () => {
    expect(normalizeStatus(undefined)).toBe("draft");
    expect(normalizeStatus("완료")).toBe("draft");
    expect(nextStatus(undefined)).toBe("revise");
  });

  it("한국어 라벨", () => {
    expect(docStatusLabel("draft")).toBe("초고");
    expect(docStatusLabel("revise")).toBe("퇴고");
    expect(docStatusLabel("done")).toBe("완료");
  });
});
