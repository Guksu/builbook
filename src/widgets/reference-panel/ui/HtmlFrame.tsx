"use client";

import { useEffect, useRef, useState } from "react";
import { readFolderFile, resolveHref, type FsDirectoryHandle } from "@shared/fs";
import {
  bundleHtml,
  FRAME_MESSAGE,
  isFrameFileRequest,
  isFrameOpenRequest,
  type FrameFileResponse,
} from "@features/folder-reader";

interface HtmlFrameProps {
  root: FsDirectoryHandle;
  path: string;
  title: string;
  /** 틀 안에서 폴더의 다른 파일을 가리키는 링크를 눌렀을 때 — 폴더에 있는 파일이면 부른다. */
  onOpen: (path: string) => void;
}

/**
 * 이은 폴더의 html 파일(지도 같은 것)을 틀 안에 띄운다.
 * 옆에 둔 css·js는 한 장으로 묶어 넣고, 그림은 틀 안의 스크립트가 청할 때 폴더에서 읽어 건넨다.
 * 틀은 스크립트만 허용한다 — 그 문서의 스크립트는 builbook의 원고·저장소에 닿지 못한다.
 */
export function HtmlFrame({ root, path, title, onOpen }: HtmlFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setHtml(undefined);
    bundleHtml(root, path)
      .then((bundled) => {
        if (!cancelled) setHtml(bundled);
      })
      .catch(() => {
        if (!cancelled) setHtml(null);
      });
    return () => {
      cancelled = true;
    };
  }, [root, path]);

  // 틀 안의 문서가 폴더의 파일(그림)을 청하면 읽어서 건네고, 다른 파일로 가는 링크를 누르면 패널에서 연다.
  // 이 틀에서 온 청만 받고, 폴더 밖 경로는 주지 않는다.
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      const source = frame.current?.contentWindow;
      if (!source || event.source !== source) return;
      if (isFrameOpenRequest(event.data)) {
        const target = resolveHref(path, event.data.open);
        if (target && (await readFolderFile(root, target))) onOpen(target);
        return;
      }
      if (!isFrameFileRequest(event.data)) return;
      const target = resolveHref(path, event.data.href);
      const file = target ? await readFolderFile(root, target) : null;
      const reply: FrameFileResponse = { type: FRAME_MESSAGE, id: event.data.id, blob: file };
      // 틀은 출처가 없는(opaque) 문서라 받는 쪽 출처를 지정할 수 없다 — 받는 창을 위에서 확인했다.
      source.postMessage(reply, "*");
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [root, path, onOpen]);

  if (html === undefined) return <p className="p-16 text-body-sm text-fg-weak">여는 중…</p>;
  if (html === null) return <p className="p-16 text-body-sm text-fg-weak">파일을 열지 못했어요.</p>;
  return (
    <iframe
      ref={frame}
      srcDoc={html}
      title={title}
      sandbox="allow-scripts"
      className="h-full w-full flex-1 border-0 bg-bg"
    />
  );
}
