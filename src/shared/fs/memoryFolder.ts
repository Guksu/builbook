// 메모리 폴더 — FsDirectoryHandle과 같은 모양. 단위 테스트가 쓴다(브라우저의 폴더 고르기 창 없이).

import type { FsDirectoryHandle, FsFileHandle, FsHandle, FsWritable } from "./types";

// 고친 때를 서로 다르게 매기는 시계 — 같은 밀리초에 두 번 써도 구별된다.
let tick = 1_700_000_000_000;
const nextTick = () => ++tick;

class MemoryFile implements FsFileHandle {
  readonly kind = "file" as const;
  private modified = nextTick();
  constructor(
    readonly name: string,
    private content: string | Blob = "",
  ) {}
  async getFile(): Promise<File> {
    return new File([this.content], this.name, { lastModified: this.modified });
  }
  async createWritable(): Promise<FsWritable> {
    let next: string | Blob = "";
    return {
      write: async (data) => {
        next = data;
      },
      close: async () => {
        this.content = next;
        this.modified = nextTick();
      },
    };
  }
}

class MemoryDirectory implements FsDirectoryHandle {
  readonly kind = "directory" as const;
  private children = new Map<string, MemoryFile | MemoryDirectory>();
  constructor(readonly name: string) {}

  async *entries(): AsyncIterable<[string, FsHandle]> {
    for (const entry of this.children) yield entry;
  }
  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirectoryHandle> {
    const found = this.children.get(name);
    if (found?.kind === "directory") return found;
    if (found || !options?.create) throw new DOMException("폴더가 없어요", "NotFoundError");
    const made = new MemoryDirectory(name);
    this.children.set(name, made);
    return made;
  }
  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle> {
    const found = this.children.get(name);
    if (found?.kind === "file") return found;
    if (found || !options?.create) throw new DOMException("파일이 없어요", "NotFoundError");
    const made = new MemoryFile(name);
    this.children.set(name, made);
    return made;
  }
  async removeEntry(name: string): Promise<void> {
    if (!this.children.delete(name)) throw new DOMException("없어요", "NotFoundError");
  }
  /** 테스트 준비용: "인물/솜사탕.md" 같은 경로에 글 파일을 둔다. */
  put(path: string, content: string | Blob): void {
    const [head, ...rest] = path.split("/").filter(Boolean);
    if (!rest.length) {
      this.children.set(head, new MemoryFile(head, content));
      return;
    }
    let next = this.children.get(head);
    if (!next || next.kind !== "directory") {
      next = new MemoryDirectory(head);
      this.children.set(head, next);
    }
    next.put(rest.join("/"), content);
  }
}

/** { "인물/솜사탕.md": "글" } → 메모리 폴더. */
export function createMemoryFolder(name: string, files: Record<string, string | Blob> = {}): MemoryDirectory {
  const root = new MemoryDirectory(name);
  for (const [path, content] of Object.entries(files)) root.put(path, content);
  return root;
}
