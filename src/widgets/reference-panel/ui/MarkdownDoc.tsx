"use client";

import { useMemo, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { isExternalHref, resolveHref, type FsDirectoryHandle } from "@shared/fs";
import { findTarget, splitFrontmatter, type FolderIndex } from "@features/folder-reader";
import { FolderImage } from "./FolderImage";

interface MarkdownDocProps {
  root: FsDirectoryHandle;
  path: string;
  source: string;
  index: FolderIndex;
  onOpen: (path: string) => void;
  onZoom: (image: { url: string; alt: string }) => void;
}

/** 머리말에서 따로 그리는 필드 — 표에는 넣지 않는다. */
const IMAGE_KEYS = ["이미지", "image"];
const RELATION_KEYS = ["관계", "relations"];
const TITLE_KEYS = ["이름", "title", "name"];

/** 이은 폴더의 md 문서 — 머리말은 표로, 본문은 마크다운으로 그린다. 다른 문서를 가리키는 말은 눌러서 연다. */
export function MarkdownDoc({ root, path, source, index, onOpen, onZoom }: MarkdownDocProps) {
  const { data, body } = useMemo(() => splitFrontmatter(source), [source]);
  const files = useMemo(() => new Set(index.files), [index.files]);

  /** 글에 적힌 말(id·경로)이 폴더의 파일을 가리키면 그 경로. */
  const targetOf = (word: string) => findTarget(index, word, files);
  /** 문서에 적힌 상대 주소가 가리키는 파일. 뿌리 기준으로 적힌 경우도 받는다. */
  const fileOf = (href: string) => {
    const relative = resolveHref(path, href);
    if (relative && files.has(relative)) return relative;
    return targetOf(href);
  };

  /** 다른 문서를 가리키는 말이면 그 문서의 이름으로 보여 주고 누르면 연다. 이 문서 자신이나 모르는 말은 적힌 그대로. */
  const link = (word: string): ReactNode => {
    const target = targetOf(word);
    if (!target || target === path) return word;
    const text = index.byId.get(word)?.title ?? word;
    return (
      <button type="button" className="reference-link" onClick={() => onOpen(target)}>
        {text}
      </button>
    );
  };

  const components: Components = {
    a({ href, children }) {
      if (!href) return <>{children}</>;
      if (isExternalHref(href)) {
        if (href.startsWith("#")) return <>{children}</>;
        return (
          <a href={href} target="_blank" rel="noreferrer noopener">
            {children}
          </a>
        );
      }
      const target = fileOf(href);
      if (!target) return <span title="폴더에 없는 파일이에요">{children}</span>;
      return (
        <button type="button" className="reference-link" onClick={() => onOpen(target)}>
          {children}
        </button>
      );
    },
    img({ src, alt }) {
      const target = typeof src === "string" ? fileOf(src) : null;
      return <FolderImage root={root} path={target} alt={alt ?? ""} onZoom={onZoom} />;
    },
    code({ children, className }) {
      const text = String(children ?? "");
      const target = !className && !text.includes("\n") ? targetOf(text) : null;
      if (target && target !== path) {
        return (
          <code
            role="button"
            tabIndex={0}
            className="reference-link"
            onClick={() => onOpen(target)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpen(target);
              }
            }}
          >
            {children}
          </code>
        );
      }
      return <code className={className}>{children}</code>;
    },
    table({ children }) {
      return (
        <div className="reference-table">
          <table>{children}</table>
        </div>
      );
    },
  };

  const imageValue = data ? IMAGE_KEYS.map((k) => data[k]).find((v) => typeof v === "string") : undefined;
  const imagePath = typeof imageValue === "string" ? fileOf(imageValue) : null;
  const relations = data ? RELATION_KEYS.map((k) => data[k]).find(Array.isArray) : undefined;
  const fields = data
    ? Object.entries(data).filter(
        ([key]) => ![...IMAGE_KEYS, ...RELATION_KEYS, ...TITLE_KEYS].includes(key),
      )
    : [];

  const renderValue = (value: unknown): ReactNode => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "string") return link(value);
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
      return value.map((item, i) => (
        <span key={i}>
          {i > 0 && ", "}
          {renderValue(item)}
        </span>
      ));
    }
    if (typeof value === "object") {
      return Object.entries(value as Record<string, unknown>).map(([k, v], i) => (
        <span key={k}>
          {i > 0 && " · "}
          {k}: {renderValue(v)}
        </span>
      ));
    }
    return String(value);
  };

  return (
    <article className="reference-doc">
      {typeof imageValue === "string" && (
        <FolderImage
          root={root}
          path={imagePath}
          alt={typeof data?.["이름"] === "string" ? (data["이름"] as string) : ""}
          onZoom={onZoom}
          className="max-h-[320px] w-auto"
        />
      )}

      {fields.length > 0 && (
        <div className="reference-table">
          <table aria-label="머리말">
            <tbody>
              {fields.map(([key, value]) => (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{renderValue(value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {relations && relations.length > 0 && (
        <section aria-label="관계">
          <h4>관계</h4>
          <ul>
            {relations.map((item, i) => (
              <li key={i}>{renderRelation(item, link, renderValue)}</li>
            ))}
          </ul>
        </section>
      )}

      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {body}
      </Markdown>
    </article>
  );
}

/** 관계 한 줄 — {대상, 관계, 비고} 꼴이면 "대상 — 관계 (비고)"로, 아니면 있는 그대로. */
function renderRelation(
  item: unknown,
  link: (word: string) => ReactNode,
  renderValue: (value: unknown) => ReactNode,
): ReactNode {
  if (!item || typeof item !== "object" || Array.isArray(item)) return renderValue(item);
  const record = item as Record<string, unknown>;
  const target = record["대상"] ?? record.target;
  if (typeof target !== "string") return renderValue(item);
  const kind = record["관계"] ?? record.relation;
  const note = record["비고"] ?? record.note;
  return (
    <>
      {link(target)}
      {typeof kind === "string" && kind && <span className="text-fg-weak"> — {kind}</span>}
      {typeof note === "string" && note && <span className="text-fg-muted"> ({note})</span>}
    </>
  );
}
