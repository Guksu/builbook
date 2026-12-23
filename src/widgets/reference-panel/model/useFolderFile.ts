"use client";

import { useEffect, useState } from "react";
import { readFolderFile, readFolderText, type FsDirectoryHandle } from "@shared/fs";

/** 폴더의 글 파일 내용. 읽는 중은 undefined, 없으면 null. token이 바뀌면 다시 읽는다. */
export function useFolderText(root: FsDirectoryHandle, path: string, token = 0): string | null | undefined {
  const [text, setText] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setText(undefined);
    readFolderText(root, path).then((value) => {
      if (!cancelled) setText(value);
    });
    return () => {
      cancelled = true;
    };
  }, [root, path, token]);
  return text;
}

/** 폴더의 파일(그림 등)을 가리키는 임시 주소. 읽는 중은 undefined, 없으면 null. 화면에서 빠지면 주소를 거둔다. */
export function useFolderFileUrl(root: FsDirectoryHandle, path: string | null): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!path) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    let made: string | null = null;
    setUrl(undefined);
    readFolderFile(root, path).then((file) => {
      if (cancelled) return;
      made = file ? URL.createObjectURL(file) : null;
      setUrl(made);
    });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [root, path]);
  return url;
}
