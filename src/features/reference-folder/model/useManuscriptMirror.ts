"use client";

// 저장할 때 원고를 이은 폴더의 원고/NNN.md로도 쓴다(작품마다 켠다).
// 브라우저 안의 원고가 원본이고 폴더의 파일은 사본이다. 폴더에서 고친 것을 브라우저로 읽어 오지는 않는다.

import { useCallback, useEffect, useRef, useState } from "react";
import { getFolderLink, patchFolderLink } from "@shared/fs";
import { isManuscript, type DocumentNode } from "@entities/document";
import { applyMirror, type MirrorDoc } from "../lib/mirror";
import type { ReferenceFolder } from "./useReferenceFolder";

/** 문서가 바뀐 뒤 파일을 쓰기까지 기다리는 시간. 자동저장이 잇달아 일어날 때 한 번만 쓴다. */
const WRITE_DELAY_MS = 1000;

export interface ManuscriptMirror {
  /** 지금 폴더에 쓰고 있는가(켜져 있고 쓰기 허락도 있다). */
  active: boolean;
  /** 켜져 있지만 쓰기 허락이 없어 멈춰 있는가. */
  paused: boolean;
  /** 쓰거나 지우지 않은 파일 이름(이미 있었거나 밖에서 고친 파일). */
  conflicts: string[];
  /** 마지막으로 폴더의 파일을 쓰거나 지운 때(ISO). */
  lastWrittenAt: string | null;
  error: string | null;
  /** 위 파일들을 브라우저의 원고로 덮어쓴다. */
  overwriteConflicts: () => Promise<void>;
}

/** 폴더에 쓸 문서 — 회차만(폴더·인물 카드·설정 카드는 뺀다). 만든 차례대로 놓아 파일 이름이 흔들리지 않게 한다. */
export function manuscriptDocs(documents: readonly DocumentNode[]): MirrorDoc[] {
  return documents
    .filter((d) => d.type === "DOC" && !d.trashedAt && isManuscript(d))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((d) => ({ id: d.id, title: d.title, content: d.content, updatedAt: d.updatedAt }));
}

interface Params {
  projectId: string;
  folder: ReferenceFolder;
  documents: DocumentNode[];
  /** 문서 목록을 다 읽었는가 — 읽는 중의 빈 목록을 '문서가 다 지워졌다'로 보지 않게 한다. */
  loaded: boolean;
}

export function useManuscriptMirror({ projectId, folder, documents, loaded }: Params): ManuscriptMirror {
  const { root, mirrorEnabled, canWrite, status } = folder;
  const active = status === "ready" && mirrorEnabled && canWrite && !!root;
  const paused = mirrorEnabled && !active && status !== "loading";
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [lastWrittenAt, setLastWrittenAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 한 번에 하나씩만 쓴다 — 앞의 쓰기가 끝난 뒤 다음 쓰기를 잇는다.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ documents, root, projectId });
  latest.current = { documents, root, projectId };

  const run = useCallback((overwrite: boolean) => {
    const job = queue.current.then(async () => {
      const { documents: docsNow, root: rootNow, projectId: pid } = latest.current;
      if (!rootNow) return;
      try {
        const link = await getFolderLink(pid);
        if (!link?.mirrorEnabled) return;
        const result = await applyMirror(rootNow, manuscriptDocs(docsNow), link.mirrored, { overwrite });
        await patchFolderLink(pid, { mirrored: result.mirrored });
        setConflicts(result.conflicts);
        if (result.written.length || result.removed.length) setLastWrittenAt(new Date().toISOString());
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "폴더에 쓰지 못했어요.");
      }
    });
    queue.current = job;
    return job;
  }, []);

  useEffect(() => {
    if (!active || !loaded) return;
    const timer = setTimeout(() => void run(false), WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [active, loaded, documents, run]);

  // 꺼지거나 폴더가 바뀌면 지난 알림을 지운다.
  useEffect(() => {
    if (!active) {
      setConflicts([]);
      setError(null);
    }
  }, [active]);

  const overwriteConflicts = useCallback(() => run(true), [run]);

  return { active, paused, conflicts, lastWrittenAt, error, overwriteConflicts };
}
