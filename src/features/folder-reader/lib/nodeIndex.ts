// 이은 폴더의 찾아보기 — 어떤 파일이 있고, md 파일마다 이름·id·분류가 무엇인지.
// 관계의 대상처럼 id로 적힌 것을 파일로 이어 주고, 이름으로 찾을 때 쓴다.

import { basename, fileKind, listFolderFiles, readFolderText, type FsDirectoryHandle } from "@shared/fs";
import { splitFrontmatter, firstHeading } from "./frontmatter";

export interface IndexEntry {
  path: string;
  /** 보여 줄 이름 — 머리말의 이름(또는 title), 없으면 본문의 첫 제목, 그것도 없으면 파일 이름. */
  title: string;
  /** 머리말의 id. 없으면 null. */
  id: string | null;
  /** 머리말의 type(인물·장소 등). 없으면 null. */
  type: string | null;
}

export interface FolderIndex {
  /** 모든 파일 경로(정렬됨). */
  files: string[];
  /** md 파일의 찾아보기. */
  entries: IndexEntry[];
  byPath: Map<string, IndexEntry>;
  byId: Map<string, IndexEntry>;
}

export const EMPTY_INDEX: FolderIndex = { files: [], entries: [], byPath: new Map(), byId: new Map() };

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

export function entryFromMarkdown(path: string, source: string): IndexEntry {
  const { data, body } = splitFrontmatter(source);
  const title = text(data?.["이름"]) ?? text(data?.title) ?? text(data?.name) ?? firstHeading(body) ?? basename(path);
  return { path, title, id: text(data?.id), type: text(data?.type) };
}

/** 폴더를 훑어 찾아보기를 만든다. md 파일은 머리말을 읽는다(한 번에 여러 개씩). */
export async function buildFolderIndex(root: FsDirectoryHandle): Promise<FolderIndex> {
  const files = await listFolderFiles(root);
  const markdown = files.filter((path) => fileKind(path) === "markdown");
  const entries: IndexEntry[] = [];
  const BATCH = 24;
  for (let i = 0; i < markdown.length; i += BATCH) {
    const batch = await Promise.all(
      markdown.slice(i, i + BATCH).map(async (path) => {
        const source = await readFolderText(root, path);
        return source === null ? null : entryFromMarkdown(path, source);
      }),
    );
    for (const entry of batch) if (entry) entries.push(entry);
  }
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const byId = new Map<string, IndexEntry>();
  for (const entry of entries) if (entry.id && !byId.has(entry.id)) byId.set(entry.id, entry);
  return { files, entries, byPath, byId };
}

/**
 * 글에 적힌 말(경로, 뿌리 기준 경로, id)이 폴더의 어느 파일을 가리키는지 찾는다. 없으면 null.
 * 문서 본문의 `임무/에스민_호수_골렘.md`나 관계의 대상 `lore.spirit`을 누를 수 있게 하는 데 쓴다.
 */
export function findTarget(index: FolderIndex, word: string, fileSet?: Set<string>): string | null {
  const w = word.trim();
  if (!w) return null;
  const byId = index.byId.get(w);
  if (byId) return byId.path;
  const files = fileSet ?? new Set(index.files);
  const path = w.replace(/^\.?\//, "");
  return files.has(path) ? path : null;
}

/** 이름·id·경로로 찾는다. 이름이 그 말로 시작하는 것 → 이름에 든 것 → id·경로에 든 것 차례. */
export function searchIndex(index: FolderIndex, query: string, limit = 50): IndexEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts: IndexEntry[] = [];
  const inTitle: IndexEntry[] = [];
  const elsewhere: IndexEntry[] = [];
  for (const entry of index.entries) {
    const title = entry.title.toLowerCase();
    if (title.startsWith(q)) starts.push(entry);
    else if (title.includes(q)) inTitle.push(entry);
    else if (entry.id?.toLowerCase().includes(q) || entry.path.toLowerCase().includes(q)) elsewhere.push(entry);
  }
  return [...starts, ...inTitle, ...elsewhere].slice(0, limit);
}

export interface TreeNode {
  name: string;
  path: string;
  kind: "directory" | "file";
  children: TreeNode[];
}

/** 파일 경로 목록 → 폴더 나무(폴더 먼저, 이름 차례). */
export function buildTree(files: readonly string[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", kind: "directory", children: [] };
  for (const file of files) {
    const parts = file.split("/");
    let node = root;
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join("/");
      const isFile = i === parts.length - 1;
      let child = node.children.find((c) => c.name === part && c.kind === (isFile ? "file" : "directory"));
      if (!child) {
        child = { name: part, path, kind: isFile ? "file" : "directory", children: [] };
        node.children.push(child);
      }
      node = child;
    });
  }
  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) =>
      a.kind === b.kind ? a.name.localeCompare(b.name, "ko", { numeric: true }) : a.kind === "directory" ? -1 : 1,
    );
    for (const n of nodes) sort(n.children);
  };
  sort(root.children);
  return root.children;
}
