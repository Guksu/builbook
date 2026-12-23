// 이은 폴더를 읽고 쓰는 함수 모음. 경로는 폴더 뿌리에서 시작하는 "인물/솜사탕.md" 꼴(앞뒤 / 없음)이다.
// 폴더를 여는 기능(File System Access API)은 Chrome·Edge에만 있다.

import type {
  FsDirectoryHandle,
  FsFileHandle,
  FsPermissionMode,
  FsPermissionState,
} from "./types";

type PickerWindow = Window & {
  showDirectoryPicker?: (options?: { id?: string; mode?: FsPermissionMode }) => Promise<FsDirectoryHandle>;
};

/** 이 브라우저가 컴퓨터의 폴더를 열 수 있는가. */
export function isFolderAccessSupported(): boolean {
  return typeof window !== "undefined" && typeof (window as PickerWindow).showDirectoryPicker === "function";
}

/** 폴더 고르기 창을 띄운다. 사용자가 닫으면 null. 클릭 같은 사용자 동작 안에서 불러야 한다. */
export async function pickDirectory(): Promise<FsDirectoryHandle | null> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) return null;
  try {
    return await picker.call(window, { id: "builbook-reference", mode: "read" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

/** 지금 허락 상태. 묻는 기능이 없는 핸들(브라우저 안 저장소의 폴더 등)은 허락된 것으로 본다. */
export async function queryFolderPermission(
  handle: FsDirectoryHandle,
  mode: FsPermissionMode,
): Promise<FsPermissionState> {
  if (!handle.queryPermission) return "granted";
  try {
    return await handle.queryPermission({ mode });
  } catch {
    return "prompt";
  }
}

/** 허락을 청한다. 클릭 같은 사용자 동작 안에서 불러야 브라우저가 창을 띄운다. */
export async function requestFolderPermission(
  handle: FsDirectoryHandle,
  mode: FsPermissionMode,
): Promise<FsPermissionState> {
  if (!handle.requestPermission) return "granted";
  try {
    return await handle.requestPermission({ mode });
  } catch {
    return "denied";
  }
}

const segments = (path: string) => path.split("/").filter(Boolean);

async function directoryAt(
  root: FsDirectoryHandle,
  parts: string[],
  create: boolean,
): Promise<FsDirectoryHandle | null> {
  let dir = root;
  for (const part of parts) {
    try {
      dir = await dir.getDirectoryHandle(part, { create });
    } catch {
      return null;
    }
  }
  return dir;
}

async function fileHandleAt(
  root: FsDirectoryHandle,
  path: string,
  create: boolean,
): Promise<FsFileHandle | null> {
  const parts = segments(path);
  const name = parts.pop();
  if (!name) return null;
  const dir = await directoryAt(root, parts, create);
  if (!dir) return null;
  try {
    return await dir.getFileHandle(name, { create });
  } catch {
    return null;
  }
}

/** 파일을 읽는다. 없으면 null. */
export async function readFolderFile(root: FsDirectoryHandle, path: string): Promise<File | null> {
  const handle = await fileHandleAt(root, path, false);
  if (!handle) return null;
  try {
    return await handle.getFile();
  } catch {
    return null;
  }
}

/** 글 파일을 읽는다. 없으면 null. */
export async function readFolderText(root: FsDirectoryHandle, path: string): Promise<string | null> {
  const file = await readFolderFile(root, path);
  return file ? file.text() : null;
}

/** 글 파일을 쓴다(없으면 만들고, 중간 폴더도 만든다). 쓰기 허락이 있어야 한다. */
export async function writeFolderText(root: FsDirectoryHandle, path: string, text: string): Promise<void> {
  const handle = await fileHandleAt(root, path, true);
  if (!handle) throw new Error(`파일을 만들 수 없어요: ${path}`);
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

/** 파일을 지운다. 없으면 아무 일도 하지 않는다. */
export async function removeFolderFile(root: FsDirectoryHandle, path: string): Promise<void> {
  const parts = segments(path);
  const name = parts.pop();
  if (!name) return;
  const dir = await directoryAt(root, parts, false);
  if (!dir) return;
  try {
    await dir.removeEntry(name);
  } catch {
    /* 이미 없다 */
  }
}

/** 훑지 않는 폴더 — 숨김 폴더(.git, .obsidian 등)와 패키지 폴더. */
const SKIPPED_DIRECTORIES = new Set(["node_modules"]);
const isSkipped = (name: string) => name.startsWith(".") || SKIPPED_DIRECTORIES.has(name);

/** 폴더 아래의 모든 파일 경로(정렬됨). 숨김 파일·폴더는 뺀다. limit를 넘으면 거기서 멈춘다. */
export async function listFolderFiles(root: FsDirectoryHandle, limit = 5000): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: FsDirectoryHandle, prefix: string): Promise<void> {
    for await (const [name, handle] of dir.entries()) {
      if (out.length >= limit) return;
      if (isSkipped(name)) continue;
      if (handle.kind === "directory") await walk(handle, `${prefix}${name}/`);
      else out.push(`${prefix}${name}`);
    }
  }
  await walk(root, "");
  return out.sort((a, b) => a.localeCompare(b, "ko"));
}
