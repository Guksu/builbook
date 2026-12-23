// 작품에 이은 컴퓨터 폴더 — 잇기·허락 받기와, 원고를 그 폴더의 md로도 쓰기.
// 폴더의 파일을 읽어 보여 주는 쪽(md 머리말·찾아보기·html 묶기)은 @features/folder-reader에 있다.
export { useReferenceFolder, type ReferenceFolder, type FolderStatus } from "./model/useReferenceFolder";
export { useManuscriptMirror, manuscriptDocs, type ManuscriptMirror } from "./model/useManuscriptMirror";
export { MANUSCRIPT_DIR } from "./lib/mirror";
