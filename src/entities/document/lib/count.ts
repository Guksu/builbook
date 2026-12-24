// 문서 분량 — 지금 규칙으로 센 수치가 저장돼 있으면 쓰고, 아니면(옛 레코드) 본문에서 다시 센다.
// 단어/글자(공백 포함/제외) 세 수치를 함께 다뤄 단위를 바꿔도 숫자가 즉시 따라온다.

import {
  measureContent,
  pickCount,
  ZERO_MEASURE,
  type CountUnit,
  type TextMeasure,
} from "@shared/lib";
import type { DocumentNode } from "../model/types";

/**
 * 글자 수를 세는 규칙의 번호. 규칙을 바꾸면 하나 올린다 — 저장된 옛 수치를 쓰지 않고 다시 센다.
 * 2 = 문피아 기준(2026-12-24): 줄바꿈을 세지 않는다. 그 전 레코드에는 번호가 없다.
 */
export const COUNT_RULE = 2;

/** 문서 레코드에 저장할 분량 필드. 수치와 규칙 번호는 늘 함께 쓴다. */
export function countFields(measure: TextMeasure) {
  return {
    wordCount: measure.words,
    charCount: measure.chars,
    charCountNoSpace: measure.charsNoSpace,
    countRule: COUNT_RULE,
  };
}

// 옛 레코드는 다시 저장될 때까지 읽을 때마다 세야 한다 — 같은 본문 객체는 한 번만 센다.
const recounted = new WeakMap<object, TextMeasure>();

function recount(content: object): TextMeasure {
  const cached = recounted.get(content);
  if (cached) return cached;
  const measure = measureContent(content);
  recounted.set(content, measure);
  return measure;
}

export function measureDocument(
  doc: Pick<DocumentNode, "type" | "content" | "wordCount" | "charCount" | "charCountNoSpace" | "countRule">,
): TextMeasure {
  if (doc.type !== "DOC") return ZERO_MEASURE;
  if (doc.countRule !== COUNT_RULE && doc.content && typeof doc.content === "object") {
    return recount(doc.content);
  }
  // 지금 규칙으로 센 값이거나, 다시 셀 본문이 없는 레코드.
  return { words: doc.wordCount ?? 0, chars: doc.charCount ?? 0, charsNoSpace: doc.charCountNoSpace ?? 0 };
}

export function docCount(doc: DocumentNode, unit: CountUnit): number {
  return pickCount(measureDocument(doc), unit);
}

// 작품 전체 분량 — DOC만 합산(FOLDER 제외). 휴지통 제외는 호출부가 selectActiveDocuments로.
export function sumDocCounts(docs: readonly DocumentNode[], unit: CountUnit): number {
  return docs.reduce((sum, d) => sum + (d.type === "DOC" ? docCount(d, unit) : 0), 0);
}
