"use client";

// 참고 패널 — 작품에 이은 컴퓨터 폴더의 설정 문서(md)·그림·지도를 본문 옆에서 읽는다.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, ConfirmModal, ContextMenu, Input, usePersistedState, cn } from "@shared/ui";
import { MANUSCRIPT_DIR, type ManuscriptMirror, type ReferenceFolder } from "@features/reference-folder";
import { buildTree, searchIndex } from "@features/folder-reader";
import { basename, fileKind, type FsDirectoryHandle } from "@shared/fs";
import { useFolderIndex } from "../model/useFolderIndex";
import { useFolderText } from "../model/useFolderFile";
import { FolderImage } from "./FolderImage";
import { FolderTree } from "./FolderTree";
import { HtmlFrame } from "./HtmlFrame";
import { MarkdownDoc } from "./MarkdownDoc";

export interface ReferencePanelProps {
  projectId: string;
  folder: ReferenceFolder;
  mirror: ManuscriptMirror;
}

const isPathOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";
/** 글 파일을 화면에 다 그리지 않는 크기(글자 수). */
const TEXT_LIMIT = 200_000;

export function ReferencePanel({ projectId, folder, mirror }: ReferencePanelProps) {
  const { status, name, root } = folder;
  return (
    <section aria-label="참고" className="flex h-full min-h-0 flex-col">
      {status === "ready" && root ? (
        <LinkedFolder projectId={projectId} folder={folder} mirror={mirror} root={root} />
      ) : (
        <div className="p-16">
          <p className="mb-12 text-caption font-medium text-fg-weak">참고</p>
          {status === "loading" && <p className="text-body-sm text-fg-weak">확인하는 중…</p>}
          {status === "unsupported" && (
            <p className="text-body-sm text-fg-weak">
              이 브라우저는 컴퓨터의 폴더를 열지 못해요. Chrome이나 Edge에서 열면 쓸 수 있어요.
            </p>
          )}
          {status === "none" && (
            <>
              <p className="text-body-sm text-fg-weak">
                컴퓨터의 폴더를 이으면 그 안의 설정 문서(md), 그림, 지도를 여기서 볼 수 있어요. 폴더의 파일은 이
                브라우저에서만 읽고 다른 곳으로 보내지 않아요.
              </p>
              <Button size="sm" className="mt-12" onClick={() => void folder.link()}>
                폴더 잇기
              </Button>
            </>
          )}
          {status === "needs-permission" && (
            <>
              <p className="text-body-sm text-fg-weak">
                <b className="text-fg">{name}</b> 폴더를 다시 읽으려면 허락이 필요해요. 허락 창에서 &lsquo;방문할
                때마다 허용&rsquo;을 고르면 다음부터 묻지 않아요.
              </p>
              <div className="mt-12 flex gap-8">
                <Button size="sm" onClick={() => void folder.grant()}>
                  허락하기
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void folder.unlink()}>
                  잇기 끊기
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

interface LinkedFolderProps extends ReferencePanelProps {
  root: FsDirectoryHandle;
}

function LinkedFolder({ projectId, folder, mirror, root }: LinkedFolderProps) {
  const { index, loading, error, reload } = useFolderIndex(root);
  const [current, setCurrent] = usePersistedState<string | null>(
    `builbook:reference-path:${projectId}`,
    null,
    isPathOrNull,
  );
  // 뒤로·앞으로 — 지나온 문서를 기억한다(목록 화면은 null).
  const [back, setBack] = useState<(string | null)[]>([]);
  const [forward, setForward] = useState<(string | null)[]>([]);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [confirmMirror, setConfirmMirror] = useState(false);
  const [zoom, setZoom] = useState<{ url: string; alt: string } | null>(null);
  const [readToken, setReadToken] = useState(0);

  const tree = useMemo(() => buildTree(index.files), [index.files]);
  const results = useMemo(() => searchIndex(index, query), [index, query]);
  const files = useMemo(() => new Set(index.files), [index.files]);

  const open = (path: string | null) => {
    setQuery("");
    if (path === current) return;
    setBack((b) => [...b, current]);
    setForward([]);
    setCurrent(path);
  };
  // 아래로 내려 주는 열기 함수는 한 번만 만든다 — 지도 틀의 메시지 듣기가 렌더마다 다시 붙지 않게.
  const openRef = useRef(open);
  openRef.current = open;
  const openFile = useCallback((path: string) => openRef.current(path), []);
  const goBack = () => {
    if (!back.length) return;
    setForward((f) => [current, ...f]);
    setCurrent(back[back.length - 1]);
    setBack((b) => b.slice(0, -1));
  };
  const goForward = () => {
    if (!forward.length) return;
    setBack((b) => [...b, current]);
    setCurrent(forward[0]);
    setForward((f) => f.slice(1));
  };
  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  const refresh = () => {
    reload();
    setReadToken((t) => t + 1);
  };

  const trimmed = query.trim();
  const missing = current !== null && !loading && index.files.length > 0 && !files.has(current);

  return (
    <>
      <header className="shrink-0 border-b border-border p-12">
        <div className="mb-8 flex items-center gap-4">
          <span className="text-caption font-medium text-fg-weak">참고</span>
          <span className="min-w-0 flex-1 truncate text-caption text-fg-muted" title={folder.name ?? undefined}>
            {folder.name}
          </span>
          <IconButton label="뒤로" disabled={!back.length} onClick={goBack}>
            ←
          </IconButton>
          <IconButton label="앞으로" disabled={!forward.length} onClick={goForward}>
            →
          </IconButton>
          <IconButton label="폴더 다시 읽기" onClick={refresh}>
            ⟳
          </IconButton>
          <IconButton
            label="폴더 메뉴"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setMenu({ x: r.right - 200, y: r.bottom + 4 });
            }}
          >
            ⋯
          </IconButton>
        </div>
        <Input
          placeholder="이름으로 찾기"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="참고 문서 찾기"
        />
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        {trimmed ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            {results.length === 0 ? (
              <p className="px-8 py-12 text-body-sm text-fg-weak">
                <b className="text-fg">&lsquo;{trimmed}&rsquo;</b>(으)로 찾은 문서가 없어요.
              </p>
            ) : (
              <ul aria-label="찾은 문서" className="flex flex-col gap-2">
                {results.map((entry) => (
                  <li key={entry.path}>
                    <button
                      type="button"
                      onClick={() => open(entry.path)}
                      className="w-full rounded-md px-8 py-6 text-left hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <span className="block truncate text-body-sm font-medium text-fg">{entry.title}</span>
                      <span className="block truncate text-caption text-fg-muted">
                        {entry.type ? `${entry.type} · ` : ""}
                        {entry.path}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : current === null ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            {loading && index.files.length === 0 && (
              <p className="px-8 py-12 text-body-sm text-fg-weak">폴더를 읽는 중…</p>
            )}
            {error && <p className="px-8 py-12 text-body-sm text-error">{error}</p>}
            {!loading && !error && index.files.length === 0 && (
              <p className="px-8 py-12 text-body-sm text-fg-weak">폴더에 파일이 없어요.</p>
            )}
            <FolderTree nodes={tree} expanded={expanded} onToggle={toggle} onOpen={open} current={current} />
          </div>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-8 border-b border-border px-12 py-6">
              <button
                type="button"
                onClick={() => open(null)}
                className="shrink-0 rounded-md px-6 py-2 text-caption text-fg-weak hover:bg-bg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                목록
              </button>
              <span className="min-w-0 flex-1 truncate text-caption text-fg-muted" title={current}>
                {current}
              </span>
            </div>
            {missing ? (
              <p className="p-16 text-body-sm text-fg-weak">이 파일이 폴더에 없어요. 이름이 바뀌었거나 지워졌어요.</p>
            ) : (
              <FileView
                key={current}
                root={root}
                path={current}
                index={index}
                readToken={readToken}
                onOpen={openFile}
                onZoom={setZoom}
              />
            )}
          </>
        )}
      </div>

      <MirrorStatus folder={folder} mirror={mirror} />

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label="폴더 메뉴"
          items={[
            {
              label: "원고를 이 폴더에도 쓰기",
              checkbox: true,
              checked: folder.mirrorEnabled,
              onSelect: () => {
                if (folder.mirrorEnabled) void folder.setMirrorEnabled(false);
                else setConfirmMirror(true);
              },
            },
            { label: "다른 폴더로 바꾸기", onSelect: () => void folder.link() },
            { label: "잇기 끊기", danger: true, onSelect: () => void folder.unlink() },
          ]}
          onClose={() => setMenu(null)}
        />
      )}

      <ConfirmModal
        open={confirmMirror}
        onClose={() => setConfirmMirror(false)}
        onConfirm={async () => {
          await folder.setMirrorEnabled(true);
        }}
        title="원고를 이 폴더에도 쓸까요?"
        description={`저장할 때마다 회차를 '${folder.name}/${MANUSCRIPT_DIR}' 폴더에 001.md 같은 파일로 써요. 원본은 이 브라우저에 있는 원고예요. 폴더의 파일을 고쳐도 여기로 돌아오지 않아요. 켜면 브라우저가 폴더를 고쳐도 되는지 물어요.`}
        confirmText="켜기"
      />

      {zoom && <ImageZoom image={zoom} onClose={() => setZoom(null)} />}
    </>
  );
}

interface FileViewProps {
  root: FsDirectoryHandle;
  path: string;
  index: ReturnType<typeof useFolderIndex>["index"];
  readToken: number;
  onOpen: (path: string) => void;
  onZoom: (image: { url: string; alt: string }) => void;
}

/** 파일 하나 — 종류에 따라 문서·그림·지도(html)·글로 보여 준다. */
function FileView({ root, path, index, readToken, onOpen, onZoom }: FileViewProps) {
  const kind = fileKind(path);
  if (kind === "html") {
    return <HtmlFrame key={readToken} root={root} path={path} title={basename(path)} onOpen={onOpen} />;
  }
  if (kind === "image") {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-12">
        <FolderImage root={root} path={path} alt={basename(path)} onZoom={onZoom} className="w-full rounded-md" />
      </div>
    );
  }
  if (kind === "other") {
    return <p className="p-16 text-body-sm text-fg-weak">이 종류의 파일은 여기서 열지 못해요.</p>;
  }
  return <TextFile root={root} path={path} index={index} readToken={readToken} onOpen={onOpen} onZoom={onZoom} />;
}

function TextFile({ root, path, index, readToken, onOpen, onZoom }: FileViewProps) {
  const source = useFolderText(root, path, readToken);
  if (source === undefined) return <p className="p-16 text-body-sm text-fg-weak">여는 중…</p>;
  if (source === null) return <p className="p-16 text-body-sm text-fg-weak">파일을 열지 못했어요.</p>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-16">
      {fileKind(path) === "markdown" ? (
        <MarkdownDoc root={root} path={path} source={source} index={index} onOpen={onOpen} onZoom={onZoom} />
      ) : (
        <pre className="whitespace-pre-wrap break-words text-caption font-normal text-fg">
          {source.length > TEXT_LIMIT ? `${source.slice(0, TEXT_LIMIT)}\n\n… (뒤는 줄였어요)` : source}
        </pre>
      )}
    </div>
  );
}

/** 원고를 폴더에 쓰는 상태 — 켜져 있을 때만 패널 아래에 보인다. */
function MirrorStatus({ folder, mirror }: { folder: ReferenceFolder; mirror: ManuscriptMirror }) {
  if (!folder.mirrorEnabled) return null;
  const time = mirror.lastWrittenAt
    ? new Date(mirror.lastWrittenAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <div
      role="status"
      aria-label="원고 쓰기 상태"
      className="shrink-0 border-t border-border px-12 py-8 text-caption text-fg-weak"
    >
      {mirror.paused ? (
        <div className="flex items-center gap-8">
          <span className="min-w-0 flex-1">원고 쓰기가 멈춰 있어요. 폴더를 고쳐도 되는지 허락이 필요해요.</span>
          <Button size="sm" variant="secondary" className="shrink-0" onClick={() => void folder.grant()}>
            허락하기
          </Button>
        </div>
      ) : (
        <p>
          원고를 &lsquo;{MANUSCRIPT_DIR}&rsquo; 폴더에도 쓰고 있어요{time ? ` · ${time}에 씀` : ""}
        </p>
      )}
      {mirror.error && <p className="mt-4 text-error">{mirror.error}</p>}
      {mirror.conflicts.length > 0 && (
        <div className="mt-6">
          <p className="text-fg">
            쓰지 않은 파일 {mirror.conflicts.length}개: {mirror.conflicts.slice(0, 5).join(", ")}
            {mirror.conflicts.length > 5 ? " 등" : ""}
          </p>
          <p className="mt-2">이미 있던 파일이거나, 다른 프로그램에서 고친 파일이에요.</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-6"
            onClick={() => void mirror.overwriteConflicts()}
          >
            브라우저의 원고로 덮어쓰기
          </Button>
        </div>
      )}
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-24 w-24 shrink-0 items-center justify-center rounded-md text-body-sm text-fg-weak",
        "hover:bg-bg hover:text-fg disabled:pointer-events-none disabled:opacity-30",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <span aria-hidden>{children}</span>
    </button>
  );
}

/** 그림 크게 보기 — 화면을 덮고, 누르거나 Esc로 닫는다. */
function ImageZoom({ image, onClose }: { image: { url: string; alt: string }; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt ? `${image.alt} 크게 보기` : "그림 크게 보기"}
      onClick={onClose}
      className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/80 p-24"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 컴퓨터 폴더에서 읽은 임시 주소 */}
      <img src={image.url} alt={image.alt} className="max-h-full max-w-full object-contain" />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute right-16 top-16 rounded-md bg-black/60 px-12 py-6 text-body-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        닫기
      </button>
    </div>
  );
}
