// 문서 종류(kind). 새 문서는 모두 회차이고 kind를 저장하지 않는다.
// 인물·설정 카드는 이제 새로 만들지 않지만(설정은 작품에 이은 폴더의 지식 문서로 본다), 예전에 만들었거나
// 리서치 노트에서 옮긴 카드가 남아 있다. kind로 회차 분량표·내보내기에서 원고가 아닌 것을 걸러낸다.

export type DocumentKind = "episode" | "character" | "setting";

const KIND_LABEL: Record<DocumentKind, string> = {
  episode: "회차",
  character: "인물 카드",
  setting: "설정 카드",
};

export const kindLabel = (kind: DocumentKind) => KIND_LABEL[kind] ?? "회차";

/** 원고(회차)인가 — kind가 없는 옛 문서는 회차로 본다. */
export function isManuscript(doc: { kind?: string }): boolean {
  return doc.kind === undefined || doc.kind === "episode";
}
