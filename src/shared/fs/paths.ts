// 이은 폴더 안의 경로 다루기 — 순수 함수. 경로는 폴더 뿌리에서 시작하는 "인물/솜사탕.md" 꼴이다(앞뒤 / 없음).

export type FileKind = "markdown" | "image" | "html" | "text" | "other";

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"]);
const TEXT_EXT = new Set(["txt", "json", "yaml", "yml", "csv", "js", "ts", "css", "py"]);

export function extname(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function fileKind(path: string): FileKind {
  const ext = extname(path);
  if (ext === "md" || ext === "markdown") return "markdown";
  if (IMAGE_EXT.has(ext)) return "image";
  if (ext === "html" || ext === "htm") return "html";
  if (TEXT_EXT.has(ext)) return "text";
  return "other";
}

export function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** "인물/솜사탕.md" → "솜사탕" */
export function basename(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/** "a/./b/../c" → "a/c". 뿌리 밖으로 나가면 null. */
export function normalizePath(path: string): string | null {
  const out: string[] = [];
  for (const part of path.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

/** 문서 안의 링크·그림 주소가 폴더 밖(웹 주소, 메일, 문서 안 닻)을 가리키는가. */
export function isExternalHref(href: string): boolean {
  return EXTERNAL.test(href.trim());
}

/**
 * 문서(fromPath)에 적힌 상대 주소(href)를 폴더 뿌리 기준 경로로 바꾼다.
 * "/"로 시작하면 뿌리 기준. 바깥 주소이거나 뿌리 밖으로 나가면 null. 뒤의 #닻과 ?질의는 뗀다.
 */
export function resolveHref(fromPath: string, href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || isExternalHref(trimmed)) return null;
  let target = trimmed.replace(/[?#].*$/, "");
  try {
    target = decodeURIComponent(target);
  } catch {
    /* 잘못된 % 표기 — 적힌 그대로 쓴다 */
  }
  if (!target) return null;
  if (target.startsWith("/")) return normalizePath(target);
  const base = dirname(fromPath);
  return normalizePath(base ? `${base}/${target}` : target);
}
