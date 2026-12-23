"use client";

import { cn } from "@shared/ui";
import type { TreeNode } from "@features/folder-reader";

interface FolderTreeProps {
  nodes: TreeNode[];
  expanded: ReadonlySet<string>;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
  /** 지금 열려 있는 파일. */
  current: string | null;
  depth?: number;
}

const displayName = (name: string) => name.replace(/\.(md|markdown)$/i, "");

/** 이은 폴더의 파일 나무. 폴더는 접고 펴고, 파일은 눌러서 연다. */
export function FolderTree({ nodes, expanded, onToggle, onOpen, current, depth = 0 }: FolderTreeProps) {
  return (
    <ul aria-label={depth === 0 ? "폴더의 파일" : undefined} className="flex flex-col">
      {nodes.map((node) => {
        const open = expanded.has(node.path);
        const isDir = node.kind === "directory";
        return (
          <li key={`${node.kind}:${node.path}`}>
            <button
              type="button"
              aria-expanded={isDir ? open : undefined}
              aria-current={!isDir && node.path === current ? "page" : undefined}
              onClick={() => (isDir ? onToggle(node.path) : onOpen(node.path))}
              style={{ paddingLeft: 8 + depth * 14 }}
              className={cn(
                "flex w-full items-center gap-6 rounded-md py-4 pr-8 text-left text-body-sm hover:bg-bg",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                !isDir && node.path === current ? "bg-primary-weak text-fg" : "text-fg",
              )}
            >
              <span aria-hidden className="w-10 shrink-0 text-center text-[10px] text-fg-muted">
                {isDir ? (open ? "▾" : "▸") : ""}
              </span>
              <span className={cn("min-w-0 flex-1 truncate", isDir && "font-medium")}>
                {isDir ? node.name : displayName(node.name)}
              </span>
              {isDir && <span className="shrink-0 text-caption tabular-nums text-fg-muted">{countFiles(node)}</span>}
            </button>
            {isDir && open && (
              <FolderTree
                nodes={node.children}
                expanded={expanded}
                onToggle={onToggle}
                onOpen={onOpen}
                current={current}
                depth={depth + 1}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function countFiles(node: TreeNode): number {
  return node.children.reduce((sum, child) => sum + (child.kind === "file" ? 1 : countFiles(child)), 0);
}
