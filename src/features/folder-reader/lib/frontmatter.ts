// md 파일 맨 위의 머리말(--- 사이의 YAML)을 본문과 나눈다 — 순수 함수.

import { parse } from "yaml";

export interface ParsedMarkdown {
  /** 머리말의 필드(적힌 차례 그대로). 머리말이 없거나 읽지 못하면 null. */
  data: Record<string, unknown> | null;
  body: string;
}

const FENCE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export function splitFrontmatter(text: string): ParsedMarkdown {
  const source = text.replace(/^\uFEFF/, "");
  const match = FENCE.exec(source);
  if (!match) return { data: null, body: source };
  try {
    const data: unknown = parse(match[1]);
    if (!data || typeof data !== "object" || Array.isArray(data)) return { data: null, body: source };
    return { data: data as Record<string, unknown>, body: source.slice(match[0].length) };
  } catch {
    // 머리말을 읽지 못하면 파일 전체를 본문으로 보여 준다(내용을 숨기지 않는다).
    return { data: null, body: source };
  }
}

/** 본문의 첫 제목(# 제목). 없으면 null. */
export function firstHeading(body: string): string | null {
  const match = /^#{1,3}[ \t]+(.+?)[ \t]*#*$/m.exec(body);
  return match ? match[1].trim() : null;
}
