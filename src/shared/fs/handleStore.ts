// 작품에 이은 폴더의 핸들을 브라우저에 기억해 둔다.
// 핸들은 JSON으로 바꿀 수 없어서 원고 DB(builbook)와 백업 파일에는 넣지 않고, 작은 DB를 따로 쓴다.
// 그래서 원고 DB의 버전·스토어는 그대로다. 다른 브라우저나 기기에서는 폴더를 다시 이어야 한다.

import { openDB, type IDBPDatabase } from "idb";
import type { FsDirectoryHandle } from "./types";

const DB_NAME = "builbook-folders";
const STORE = "links";

/** 폴더에 쓴 원고 파일 하나 — 어느 문서를 어떤 이름으로, 언제 고친 내용까지 썼는가. */
export interface MirroredFile {
  name: string;
  updatedAt: string;
  /** 우리가 쓴 직후 그 파일의 고친 때(File.lastModified). 지금 값과 다르면 밖에서 고친 것이다. */
  fileModified: number;
}

export interface FolderLink {
  projectId: string;
  handle: FsDirectoryHandle;
  /** 폴더 이름(허락을 다시 청할 때 보여 준다). */
  name: string;
  /** 저장할 때 원고를 이 폴더의 md 파일로도 쓰는가. */
  mirrorEnabled: boolean;
  /** 문서 id → 이 폴더에 쓴 파일. 우리가 쓴 파일만 지우거나 이름을 바꾸려고 적어 둔다. */
  mirrored: Record<string, MirroredFile>;
  linkedAt: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB는 브라우저에서만 사용할 수 있습니다."));
  }
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "projectId" });
    },
  });
  return dbPromise;
}

export async function getFolderLink(projectId: string): Promise<FolderLink | undefined> {
  return (await getDB()).get(STORE, projectId) as Promise<FolderLink | undefined>;
}

export async function putFolderLink(link: FolderLink): Promise<void> {
  await (await getDB()).put(STORE, link);
}

/** 기록의 일부만 고친다(읽고 합쳐 쓰기를 한 트랜잭션에). 기록이 없으면 아무 일도 하지 않는다. */
export async function patchFolderLink(
  projectId: string,
  patch: Partial<Omit<FolderLink, "projectId">>,
): Promise<FolderLink | undefined> {
  const tx = (await getDB()).transaction(STORE, "readwrite");
  const current = (await tx.store.get(projectId)) as FolderLink | undefined;
  if (!current) {
    await tx.done;
    return undefined;
  }
  const next = { ...current, ...patch };
  await tx.store.put(next);
  await tx.done;
  return next;
}

export async function deleteFolderLink(projectId: string): Promise<void> {
  await (await getDB()).delete(STORE, projectId);
}
