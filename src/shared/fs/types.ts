// 컴퓨터의 폴더를 다루는 핸들(File System Access API)의 필요한 부분만 적은 타입.
// 브라우저가 주는 FileSystemDirectoryHandle·FileSystemFileHandle이 이 모양을 채운다.
// TypeScript의 dom 타입에는 showDirectoryPicker·queryPermission·requestPermission이 없어서 따로 둔다.
// 테스트는 같은 모양의 메모리 폴더(memoryFolder.ts)를 쓴다.

export type FsPermissionMode = "read" | "readwrite";
export type FsPermissionState = "granted" | "denied" | "prompt";

export interface FsWritable {
  write(data: string | Blob): Promise<void>;
  close(): Promise<void>;
}

export interface FsFileHandle {
  readonly kind: "file";
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritable>;
}

export interface FsDirectoryHandle {
  readonly kind: "directory";
  readonly name: string;
  entries(): AsyncIterable<[string, FsHandle]>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  queryPermission?(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
  requestPermission?(descriptor?: { mode?: FsPermissionMode }): Promise<FsPermissionState>;
}

export type FsHandle = FsFileHandle | FsDirectoryHandle;
