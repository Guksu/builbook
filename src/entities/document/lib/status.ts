// 문서 진행 상태 — 초고 → 퇴고 → 완료 순환. 미설정은 '초고'로 본다.
// 바인더의 상태 점, 인스펙터의 상태 선택, Alt+S 단축키가 함께 쓴다.

export type DocStatus = "draft" | "revise" | "done";

export const DOC_STATUS_ORDER: readonly DocStatus[] = ["draft", "revise", "done"];

const STATUS_LABEL: Record<DocStatus, string> = {
  draft: "초고",
  revise: "퇴고",
  done: "완료",
};

export const docStatusLabel = (status: DocStatus) => STATUS_LABEL[status];

export function normalizeStatus(value: unknown): DocStatus {
  return DOC_STATUS_ORDER.includes(value as DocStatus) ? (value as DocStatus) : "draft";
}

/** 다음 상태. 완료 다음은 다시 초고(되돌릴 길을 막지 않는다). */
export function nextStatus(current: unknown): DocStatus {
  const idx = DOC_STATUS_ORDER.indexOf(normalizeStatus(current));
  return DOC_STATUS_ORDER[(idx + 1) % DOC_STATUS_ORDER.length];
}
