"use client";

// 작품에 이은 폴더 — 잇기·끊기·허락 받기와 지금 상태.
// 핸들은 이 브라우저에만 기억한다(@shared/fs의 작은 DB). 원고 DB와 백업 파일에는 들어가지 않는다.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteFolderLink,
  getFolderLink,
  isFolderAccessSupported,
  patchFolderLink,
  pickDirectory,
  putFolderLink,
  queryFolderPermission,
  requestFolderPermission,
  type FolderLink,
  type FsDirectoryHandle,
} from "@shared/fs";

export type FolderStatus =
  /** 아직 확인하는 중. */
  | "loading"
  /** 이 브라우저는 컴퓨터의 폴더를 열 수 없다(Chrome·Edge가 아님). */
  | "unsupported"
  /** 이은 폴더가 없다. */
  | "none"
  /** 이은 폴더는 있는데 브라우저가 다시 허락을 받으라고 한다(눌러서 허락). */
  | "needs-permission"
  | "ready";

export interface ReferenceFolder {
  status: FolderStatus;
  /** 폴더 이름. 이은 폴더가 없으면 null. */
  name: string | null;
  /** 읽을 수 있는 폴더. ready일 때만. */
  root: FsDirectoryHandle | null;
  /** 저장할 때 원고를 이 폴더의 md 파일로도 쓰는가(작품마다 켜고 끈다). */
  mirrorEnabled: boolean;
  /** 쓰기 허락까지 받았는가. */
  canWrite: boolean;
  /** 폴더 고르기 창을 띄워 잇는다. 골랐으면 true. */
  link: () => Promise<boolean>;
  unlink: () => Promise<void>;
  /** 허락을 다시 청한다(원고 쓰기가 켜져 있으면 쓰기까지). 눌렀을 때 불러야 한다. */
  grant: () => Promise<boolean>;
  /** 원고 쓰기를 켜고 끈다. 켤 때 쓰기 허락을 청한다. 허락을 받지 못하면 false. */
  setMirrorEnabled: (on: boolean) => Promise<boolean>;
}

interface State {
  status: FolderStatus;
  link: FolderLink | null;
  canWrite: boolean;
}

const INITIAL: State = { status: "loading", link: null, canWrite: false };

export function useReferenceFolder(projectId: string): ReferenceFolder {
  const [state, setState] = useState<State>(INITIAL);

  useEffect(() => {
    let cancelled = false;
    setState(INITIAL);
    (async () => {
      if (!isFolderAccessSupported()) {
        if (!cancelled) setState({ status: "unsupported", link: null, canWrite: false });
        return;
      }
      const link = (await getFolderLink(projectId).catch(() => undefined)) ?? null;
      if (!link) {
        if (!cancelled) setState({ status: "none", link: null, canWrite: false });
        return;
      }
      const read = await queryFolderPermission(link.handle, "read");
      const write = read === "granted" ? await queryFolderPermission(link.handle, "readwrite") : read;
      if (cancelled) return;
      setState({
        status: read === "granted" ? "ready" : "needs-permission",
        link,
        canWrite: write === "granted",
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const link = useCallback(async () => {
    const handle = await pickDirectory();
    if (!handle) return false;
    // 다른 폴더로 바꾸면 원고 쓰기 기록은 새로 시작한다(기록은 옛 폴더의 파일 이야기다).
    const next: FolderLink = {
      projectId,
      handle,
      name: handle.name,
      mirrorEnabled: false,
      mirrored: {},
      linkedAt: new Date().toISOString(),
    };
    await putFolderLink(next);
    const write = await queryFolderPermission(handle, "readwrite");
    setState({ status: "ready", link: next, canWrite: write === "granted" });
    return true;
  }, [projectId]);

  const unlink = useCallback(async () => {
    await deleteFolderLink(projectId);
    setState({ status: "none", link: null, canWrite: false });
  }, [projectId]);

  const grant = useCallback(async () => {
    const current = state.link;
    if (!current) return false;
    const mode = current.mirrorEnabled ? "readwrite" : "read";
    const granted = (await requestFolderPermission(current.handle, mode)) === "granted";
    if (granted) {
      setState({ status: "ready", link: current, canWrite: mode === "readwrite" });
      return true;
    }
    // 쓰기는 거절했어도 읽기는 될 수 있다.
    const read = await queryFolderPermission(current.handle, "read");
    setState({ status: read === "granted" ? "ready" : "needs-permission", link: current, canWrite: false });
    return false;
  }, [state.link]);

  const setMirrorEnabled = useCallback(
    async (on: boolean) => {
      const current = state.link;
      if (!current) return false;
      if (on && (await requestFolderPermission(current.handle, "readwrite")) !== "granted") return false;
      const next = (await patchFolderLink(projectId, { mirrorEnabled: on })) ?? { ...current, mirrorEnabled: on };
      setState((s) => ({ status: s.status, link: next, canWrite: on ? true : s.canWrite }));
      return true;
    },
    [projectId, state.link],
  );

  return useMemo(
    () => ({
      status: state.status,
      name: state.link?.name ?? null,
      root: state.status === "ready" ? (state.link?.handle ?? null) : null,
      mirrorEnabled: state.link?.mirrorEnabled ?? false,
      canWrite: state.canWrite,
      link,
      unlink,
      grant,
      setMirrorEnabled,
    }),
    [state, link, unlink, grant, setMirrorEnabled],
  );
}
