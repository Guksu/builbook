"use client";

import type { FsDirectoryHandle } from "@shared/fs";
import { cn } from "@shared/ui";
import { useFolderFileUrl } from "../model/useFolderFile";

interface FolderImageProps {
  root: FsDirectoryHandle;
  /** 폴더 뿌리 기준 경로. null이면 폴더에 없는 그림이다. */
  path: string | null;
  alt: string;
  /** 누르면 크게 본다. */
  onZoom?: (image: { url: string; alt: string }) => void;
  className?: string;
}

/** 이은 폴더의 그림. 누르면 크게 본다. */
export function FolderImage({ root, path, alt, onZoom, className }: FolderImageProps) {
  const url = useFolderFileUrl(root, path);
  if (url === undefined) {
    return <span className={cn("block h-80 rounded-md bg-bg", className)} aria-hidden />;
  }
  if (url === null) {
    return (
      <span className="block rounded-md border border-dashed border-border px-8 py-6 text-caption text-fg-muted">
        그림을 찾지 못했어요{alt ? ` — ${alt}` : ""}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- 컴퓨터 폴더에서 읽은 임시 주소라 next/image를 쓸 수 없다
  const image = <img src={url} alt={alt} className={className} />;
  if (!onZoom) return image;
  return (
    <button
      type="button"
      onClick={() => onZoom({ url, alt })}
      aria-label={alt ? `${alt} 크게 보기` : "그림 크게 보기"}
      className="block cursor-zoom-in rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {image}
    </button>
  );
}
