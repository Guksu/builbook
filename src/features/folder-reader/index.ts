// 이은 폴더의 파일을 읽어 보여 주는 데 쓰는 것 — md 머리말(YAML), 찾아보기, html 묶기.
// YAML 읽기 코드가 커서 참고 패널(처음 열 때 불러온다)만 이 묶음을 쓴다. 작업실 첫 화면에서 불러오지 않는다.
export { splitFrontmatter, firstHeading, type ParsedMarkdown } from "./lib/frontmatter";
export {
  EMPTY_INDEX,
  buildFolderIndex,
  buildTree,
  findTarget,
  searchIndex,
  type FolderIndex,
  type IndexEntry,
  type TreeNode,
} from "./lib/nodeIndex";
export {
  bundleHtml,
  isFrameFileRequest,
  isFrameOpenRequest,
  FRAME_MESSAGE,
  type FrameFileResponse,
} from "./lib/htmlBundle";
