// 독자 뷰 변환 — 순수 함수.
// 집필 화면과 독자가 보는 화면은 다르다. 폭이 좁고 글자가 크다.
// 그 차이 때문에 "쓸 때는 괜찮았는데 읽으면 답답한" 문단이 드러난다.
// 줄은 연재처에 붙였을 때와 같게 그린다(2026-12): 빈 줄을 지우지 않고, 문단 사이를 따로 벌리지 않는다.

import { countChars, countCharsWithSpaces, extractPlainText, toPlainLines } from "@shared/lib";

/** 한국어 평균 읽기 속도(자/분, 공백 제외). 연재 회차 예상 읽기 시간 계산용. */
export const READING_CHARS_PER_MINUTE = 600;

/**
 * ProseMirror content → 독자 뷰에 그릴 줄 배열. 연재처에 붙였을 때와 같은 줄이다:
 * 문단 하나 = 한 줄, 빈 문단 = 빈 줄 하나(장면 전환). 맨 앞과 맨 뒤의 빈 줄만 뺀다.
 */
export function toReaderLines(content: unknown): string[] {
  const lines = toPlainLines(content).split("\n");
  let start = 0;
  let end = lines.length;
  while (start < end && !lines[start].trim()) start++;
  while (end > start && !lines[end - 1].trim()) end--;
  return lines.slice(start, end);
}

/** ProseMirror content → 문단 배열(빈 줄 제거). 통계(문단 수·대사 비율)가 쓴다. */
export function toParagraphs(content: unknown): string[] {
  return extractPlainText(content)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export interface ReaderStats {
  paragraphs: number;
  chars: number;
  charsWithSpaces: number;
  /** 예상 읽기 시간(분, 최소 1). 내용이 없으면 0. */
  minutes: number;
  /** 대사(따옴표로 시작하는 문단) 비율 %. 내용이 없으면 0. */
  dialogueRatio: number;
}

// 큰따옴표류로 시작하면 대사 문단으로 본다(한국 웹소설의 지문/대사 리듬 점검용).
const DIALOGUE_START = /^["“'‘「『]/;

export function isDialogue(paragraph: string): boolean {
  return DIALOGUE_START.test(paragraph.trim());
}

export function readerStats(content: unknown): ReaderStats {
  const paragraphs = toParagraphs(content);
  const text = paragraphs.join("\n");
  const chars = countChars(text);
  const dialogue = paragraphs.filter(isDialogue).length;
  return {
    paragraphs: paragraphs.length,
    chars,
    charsWithSpaces: countCharsWithSpaces(text),
    minutes: chars ? Math.max(1, Math.round(chars / READING_CHARS_PER_MINUTE)) : 0,
    dialogueRatio: paragraphs.length
      ? Math.round((dialogue / paragraphs.length) * 100)
      : 0,
  };
}
