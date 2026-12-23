// 원고를 이은 폴더의 md 파일로도 쓰기 — 무엇을 쓰고 무엇을 지울지 정하는 순수 함수.
// 브라우저 안의 원고(IndexedDB)가 원본이고, 폴더의 파일은 거기서 만든 사본이다(한 방향).
// 폴더를 git으로 관리하면 회차마다 고친 기록이 남고, 다른 도구가 원고를 읽을 수 있다.

import { toPlainLines } from "@shared/lib";
import {
  readFolderFile,
  removeFolderFile,
  writeFolderText,
  type FsDirectoryHandle,
  type MirroredFile,
} from "@shared/fs";

/** 원고를 쓰는 하위 폴더 이름. */
export const MANUSCRIPT_DIR = "원고";

export interface MirrorDoc {
  id: string;
  title: string;
  content: unknown;
  updatedAt: string;
}

const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f]/g;

/**
 * 문서 제목 → 파일 이름(확장자 없이). 제목이 숫자로 시작하면 그 숫자를 세 자리로 맞춘다
 * ("12화 추격전" → "012"). 숫자가 없으면 제목에서 파일 이름에 못 쓰는 글자를 뺀 것.
 */
export function manuscriptBaseName(title: string): string {
  const number = /^\s*(\d{1,4})/.exec(title);
  if (number) return number[1].padStart(3, "0");
  const cleaned = title.replace(FORBIDDEN, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  return cleaned || "제목 없음";
}

/** 문서마다 파일 이름을 정한다. 같은 이름이 겹치면 뒤의 것에 -2, -3을 붙인다(문서 차례 그대로). */
export function assignFileNames(docs: readonly MirrorDoc[]): Map<string, string> {
  const used = new Map<string, number>();
  const out = new Map<string, string>();
  for (const doc of docs) {
    const base = manuscriptBaseName(doc.title);
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    out.set(doc.id, `${count === 1 ? base : `${base}-${count}`}.md`);
  }
  return out;
}

/** 파일에 쓰는 글 — 첫 줄은 제목, 본문은 연재처에 붙일 때와 같은 줄(문단 하나 = 한 줄, 빈 문단 = 빈 줄). */
export function manuscriptText(doc: MirrorDoc): string {
  const body = toPlainLines(doc.content).replace(/\s+$/, "");
  return `# ${doc.title}\n\n${body}\n`;
}

export interface MirrorPlan {
  writes: { docId: string; name: string; text: string; updatedAt: string }[];
  /** 지울 파일 이름 — 우리가 전에 썼고 이제 어느 문서의 파일도 아닌 것. */
  removes: string[];
  /** 쓸 것이 없는 문서 id(전에 쓴 그대로). */
  unchanged: string[];
}

/**
 * 지금 문서들과 전에 쓴 기록을 견주어 할 일을 정한다.
 * - 새 문서, 고친 문서(updatedAt이 다름), 이름이 바뀐 문서 → 쓴다.
 * - 전에 썼는데 문서가 없어졌거나(지움·휴지통) 이름이 바뀐 파일 → 지운다. 우리가 쓰지 않은 파일은 건드리지 않는다.
 */
export function planMirror(docs: readonly MirrorDoc[], mirrored: Record<string, MirroredFile>): MirrorPlan {
  const names = assignFileNames(docs);
  const plan: MirrorPlan = { writes: [], removes: [], unchanged: [] };
  const keep = new Set<string>();
  for (const doc of docs) {
    const name = names.get(doc.id)!;
    keep.add(name);
    const before = mirrored[doc.id];
    if (!before || before.name !== name || before.updatedAt !== doc.updatedAt) {
      plan.writes.push({ docId: doc.id, name, text: manuscriptText(doc), updatedAt: doc.updatedAt });
    } else plan.unchanged.push(doc.id);
  }
  for (const before of Object.values(mirrored)) {
    if (!keep.has(before.name) && !plan.removes.includes(before.name)) plan.removes.push(before.name);
  }
  return plan;
}

export interface MirrorResult {
  /** 적어 둘 새 기록. */
  mirrored: Record<string, MirroredFile>;
  written: string[];
  removed: string[];
  /**
   * 쓰거나 지우지 않은 파일 이름 — 우리가 쓴 적이 없는데 이미 있는 파일(내용이 다름)이거나,
   * 우리가 쓴 뒤에 다른 프로그램이 고친 파일. 사용자가 덮어쓰기를 고르면 그때 쓴다.
   */
  conflicts: string[];
}

const pathOf = (name: string) => `${MANUSCRIPT_DIR}/${name}`;

/**
 * 원고를 폴더에 쓴다. 우리가 쓴 파일만 고치고 지운다 —
 * 파일의 고친 때(lastModified)가 우리가 적어 둔 값과 같을 때만 우리 것으로 본다.
 * overwrite를 주면 그런 확인 없이 쓴다(사용자가 덮어쓰기를 골랐을 때).
 */
export async function applyMirror(
  root: FsDirectoryHandle,
  docs: readonly MirrorDoc[],
  mirrored: Record<string, MirroredFile>,
  options: { overwrite?: boolean } = {},
): Promise<MirrorResult> {
  const plan = planMirror(docs, mirrored);
  const result: MirrorResult = { mirrored: {}, written: [], removed: [], conflicts: [] };
  for (const id of plan.unchanged) result.mirrored[id] = mirrored[id];

  /** 그 이름의 파일을 우리가 썼고 그 뒤로 아무도 고치지 않았는가. */
  const records = Object.values(mirrored);
  const isOurs = (name: string, file: File) =>
    records.some((r) => r.name === name && r.fileModified === file.lastModified);

  // 지우기를 먼저 — 이름을 바꾼 문서가 옛 파일 이름을 비워 준다.
  for (const name of plan.removes) {
    const file = await readFolderFile(root, pathOf(name));
    if (!file) continue;
    if (options.overwrite || isOurs(name, file)) {
      await removeFolderFile(root, pathOf(name));
      result.removed.push(name);
    } else result.conflicts.push(name);
  }

  for (const write of plan.writes) {
    const path = pathOf(write.name);
    const existing = await readFolderFile(root, path);
    if (existing && !options.overwrite && !isOurs(write.name, existing)) {
      if ((await existing.text()) === write.text) {
        // 내용이 같다 — 쓰지 않고 우리 파일로 적어 둔다(다른 브라우저에서 다시 이은 경우).
        result.mirrored[write.docId] = {
          name: write.name,
          updatedAt: write.updatedAt,
          fileModified: existing.lastModified,
        };
        continue;
      }
      result.conflicts.push(write.name);
      // 기록은 예전 것을 그대로 둔다 — 다음에도 다시 견주게.
      if (mirrored[write.docId]) result.mirrored[write.docId] = mirrored[write.docId];
      continue;
    }
    await writeFolderText(root, path, write.text);
    const after = await readFolderFile(root, path);
    result.mirrored[write.docId] = {
      name: write.name,
      updatedAt: write.updatedAt,
      fileModified: after?.lastModified ?? 0,
    };
    result.written.push(write.name);
  }
  return result;
}
