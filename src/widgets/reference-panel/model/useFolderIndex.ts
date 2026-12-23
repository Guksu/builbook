"use client";

import { useCallback, useEffect, useState } from "react";
import type { FsDirectoryHandle } from "@shared/fs";
import { buildFolderIndex, EMPTY_INDEX, type FolderIndex } from "@features/folder-reader";

interface FolderIndexState {
  index: FolderIndex;
  /** 폴더를 훑는 중인가. */
  loading: boolean;
  error: string | null;
  /** 폴더를 다시 훑는다(밖에서 파일을 더하거나 고친 뒤). */
  reload: () => void;
}

/** 이은 폴더의 찾아보기. 폴더가 바뀌거나 reload를 부르면 다시 만든다. */
export function useFolderIndex(root: FsDirectoryHandle | null): FolderIndexState {
  const [index, setIndex] = useState<FolderIndex>(EMPTY_INDEX);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(0);

  useEffect(() => {
    if (!root) {
      setIndex(EMPTY_INDEX);
      return;
    }
    let cancelled = false;
    setLoading(true);
    buildFolderIndex(root)
      .then((next) => {
        if (cancelled) return;
        setIndex(next);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("폴더를 읽지 못했어요.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [root, token]);

  const reload = useCallback(() => setToken((t) => t + 1), []);
  return { index, loading, error, reload };
}
