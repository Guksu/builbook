// 이은 폴더의 html 파일을 한 장으로 묶는다 — 옆에 둔 css·js를 안에 끼워 넣어, 서버 없이 틀(iframe) 안에서 열 수 있게.
// 묶은 문서는 권한을 줄인 틀(sandbox, 스크립트만 허용)에서 연다. 그 안의 스크립트는 builbook의 원고·저장소에 닿지 못한다.
// 그림처럼 문서가 열린 뒤에 읽는 파일은 틀 안에 넣은 작은 스크립트가 바깥(참고 패널)에 청해서 받는다.

import { readFolderText, resolveHref, type FsDirectoryHandle } from "@shared/fs";

/** 틀과 참고 패널이 주고받는 메시지의 표지. */
export const FRAME_MESSAGE = "builbook-folder-file";

export interface FrameFileRequest {
  type: typeof FRAME_MESSAGE;
  id: number;
  /** 문서에 적힌 그대로의 상대 주소. */
  href: string;
}

export interface FrameFileResponse {
  type: typeof FRAME_MESSAGE;
  id: number;
  /** 파일 내용. 없으면 null. */
  blob: Blob | null;
}

/** 틀 안에서 폴더의 다른 파일을 가리키는 링크를 눌렀다 — 참고 패널이 그 파일을 연다. */
export interface FrameOpenRequest {
  type: typeof FRAME_MESSAGE;
  /** 링크에 적힌 그대로의 상대 주소. */
  open: string;
}

export function isFrameFileRequest(data: unknown): data is FrameFileRequest {
  const d = data as Partial<FrameFileRequest> | null;
  return !!d && d.type === FRAME_MESSAGE && typeof d.id === "number" && typeof d.href === "string";
}

export function isFrameOpenRequest(data: unknown): data is FrameOpenRequest {
  const d = data as Partial<FrameOpenRequest> | null;
  return !!d && d.type === FRAME_MESSAGE && typeof d.open === "string";
}

// 틀 안에서 도는 스크립트. 그림의 src에 폴더 안 상대 주소가 들어오면 그 주소를 그대로 읽게 두지 않고
// (틀 안에서는 읽을 수 없다) 바깥에 파일을 청해 받은 내용으로 바꿔 넣는다. 파일이 없으면 적힌 주소를
// 그대로 넣어 원래대로 실패하게 한다 — 문서가 스스로 마련한 대체 그림 처리가 그대로 돈다.
const FRAME_SCRIPT = `(function () {
  var TYPE = ${JSON.stringify(FRAME_MESSAGE)};
  var seq = 0, waiting = {}, cache = {};
  var LOCAL = /^(?![a-z][a-z0-9+.-]*:|\\/\\/|#)/i;
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== TYPE || !waiting[d.id]) return;
    var done = waiting[d.id]; delete waiting[d.id];
    done(d.blob ? URL.createObjectURL(d.blob) : null);
  });
  function load(href) {
    if (!cache[href]) cache[href] = new Promise(function (resolve) {
      var id = ++seq; waiting[id] = resolve;
      parent.postMessage({ type: TYPE, id: id, href: href }, '*');
    });
    return cache[href];
  }
  var desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  var setAttr = Element.prototype.setAttribute;
  function assign(img, value) {
    value = String(value);
    if (!value || !LOCAL.test(value)) { desc.set.call(img, value); return; }
    img.__folderSrc = value;
    load(value).then(function (url) {
      if (img.__folderSrc !== value) return;
      desc.set.call(img, url || value);
    });
  }
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true, enumerable: true,
    get: function () { return desc.get.call(this); },
    set: function (value) { assign(this, value); }
  });
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLImageElement && String(name).toLowerCase() === 'src') { assign(this, value); return; }
    return setAttr.call(this, name, value);
  };
  // 글(innerHTML)로 들어온 그림은 위에서 걸리지 않는다 — 문서에 붙을 때 본다.
  function sweep(node) {
    if (!node || node.nodeType !== 1) return;
    var imgs = node.tagName === 'IMG' ? [node] : node.querySelectorAll ? node.querySelectorAll('img[src]') : [];
    for (var i = 0; i < imgs.length; i++) {
      var raw = imgs[i].getAttribute('src');
      if (raw && LOCAL.test(raw) && imgs[i].__folderSrc !== raw) assign(imgs[i], raw);
    }
  }
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) sweep(list[i].addedNodes[j]);
  }).observe(document.documentElement, { childList: true, subtree: true });
  // 폴더의 다른 파일을 가리키는 링크(예: ../인물/솜사탕.md)는 틀 안에서 열 수 없다 — 바깥의 참고 패널에 열어 달라고 한다.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || !LOCAL.test(href)) return;
    e.preventDefault();
    parent.postMessage({ type: TYPE, open: href }, '*');
  }, true);
})();`;

/** 스크립트·스타일 글 안의 닫는 태그가 문서를 끊지 않게 한다. */
const escapeInline = (source: string, tag: "script" | "style") =>
  source.replace(new RegExp(`</(${tag})`, "gi"), "<\\/$1");

/**
 * html 파일(path)을 읽어 옆의 css·js를 끼워 넣은 한 장의 html 글로 만든다(틀의 srcdoc에 넣는다).
 * 브라우저에서만 쓴다(DOMParser).
 * 폴더 밖 주소(https:// 등)의 css·js는 그대로 둔다.
 */
export async function bundleHtml(root: FsDirectoryHandle, path: string): Promise<string | null> {
  const source = await readFolderText(root, path);
  if (source === null) return null;
  const doc = new DOMParser().parseFromString(source, "text/html");

  await Promise.all(
    Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')).map(async (link) => {
      const target = resolveHref(path, link.getAttribute("href") ?? "");
      if (!target) return;
      const css = await readFolderText(root, target);
      if (css === null) return;
      const style = doc.createElement("style");
      const media = link.getAttribute("media");
      if (media) style.setAttribute("media", media);
      style.textContent = escapeInline(css, "style");
      link.replaceWith(style);
    }),
  );
  await Promise.all(
    Array.from(doc.querySelectorAll<HTMLScriptElement>("script[src]")).map(async (script) => {
      const target = resolveHref(path, script.getAttribute("src") ?? "");
      if (!target) return;
      const js = await readFolderText(root, target);
      if (js === null) return;
      script.removeAttribute("src");
      script.textContent = escapeInline(js, "script");
    }),
  );

  const shim = doc.createElement("script");
  shim.textContent = FRAME_SCRIPT;
  doc.head.prepend(shim);
  // 이 글은 틀의 srcdoc으로 들어간다. 기준 주소를 about:srcdoc으로 두어야 문서 안의 주소(#…)를 누르거나
  // location.hash를 바꿀 때 같은 문서 안에서 움직인다 — 두지 않으면 틀이 builbook 화면으로 넘어가 버린다.
  // (blob 주소로 띄우면 권한을 줄인 틀에서 #… 이동이 아예 일어나지 않는다. 2026-12 Chromium에서 확인.)
  doc.querySelectorAll("base").forEach((el) => el.remove());
  const base = doc.createElement("base");
  base.setAttribute("href", "about:srcdoc");
  doc.head.prepend(base);
  return `<!doctype html>\n${doc.documentElement.outerHTML}`;
}
