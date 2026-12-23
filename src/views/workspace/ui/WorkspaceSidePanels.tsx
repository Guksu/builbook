"use client";

// 작업실 우측 패널 모음(참고·인스펙터·집필 현황·검색).
// 모두 집중 모드에서는 숨고, 열림 여부는 헤더 칩과 같은 상태(openPanels)를 본다.

import dynamic from "next/dynamic";
import { Inspector } from "@widgets/inspector";
import { SnapshotPanel } from "@widgets/snapshot-panel";
import { StatsPanel } from "@widgets/stats-panel";
import { SearchPanel } from "@features/search-document";
import type { ManuscriptMirror, ReferenceFolder } from "@features/reference-folder";
import type { DocumentNode } from "@entities/document";
import { cn, ResizeHandle, usePersistedState } from "@shared/ui";
import type { DocumentsApi, ProjectApi } from "../model/types";
import type { WorkspacePanels } from "../model/useWorkspacePanels";
import type { WorkspaceSelection } from "../model/useWorkspaceSelection";

// 참고 패널은 처음 열 때 불러온다 — 마크다운·YAML 읽기 코드가 커서 작업실 첫 화면에 싣지 않는다.
const ReferencePanel = dynamic(() => import("@widgets/reference-panel").then((m) => m.ReferencePanel), {
  ssr: false,
  loading: () => <p className="p-16 text-body-sm text-fg-weak">여는 중…</p>,
});

// 우측 패널 공통 클래스 — 넓은 화면은 본문 옆에 나란히, 좁은 화면(md 미만)은 헤더 아래 오버레이.
// 헤더는 가리지 않아 칩으로 다시 닫을 수 있다.
const SIDE_PANEL_FRAME =
  "shrink-0 border-l border-border bg-surface " +
  "max-md:fixed max-md:bottom-0 max-md:right-0 max-md:top-48 max-md:z-30 max-md:!w-[min(100vw,360px)] max-md:shadow-lg";
const SIDE_PANEL = `${SIDE_PANEL_FRAME} overflow-y-auto p-16`;

// 참고 패널 너비(px) — 손잡이를 끌어 바꾸고 브라우저에 기억한다. 지도·그림을 볼 때는 넓게 쓴다.
// 본문이 너무 좁아지지 않게 화면 너비에서 바인더와 본문 몫(600px)은 남긴다(아래 md:max-w).
const REFERENCE_WIDTH = { initial: 420, min: 300, max: 1200 };
const isWidth = (v: unknown): v is number =>
  typeof v === "number" && v >= REFERENCE_WIDTH.min && v <= REFERENCE_WIDTH.max;

interface WorkspaceSidePanelsProps {
  projectId: string;
  documents: DocumentNode[];
  selection: WorkspaceSelection;
  panels: WorkspacePanels;
  docs: DocumentsApi;
  projectApi: ProjectApi;
  /** 현재 편집 중인 문서의 실시간 분량(선택 단위 기준). */
  liveWords: number;
  projectTotalWords: number;
  /** 스냅샷 복원 완료 콜백(문서 캐시 갱신 + 에디터 재마운트). */
  onRestored: () => void | Promise<void>;
  /** 검색 결과 열기 — 문서를 열고 그 위치를 보여 준다. */
  onSearchSelect: (docId: string, query: string) => void;
  /** 작품 전체 바꾸기. */
  onReplaceAll: (query: string, replacement: string) => Promise<void>;
  /** 작품에 이은 컴퓨터 폴더와, 원고를 그 폴더에 쓰는 상태. */
  folder: ReferenceFolder;
  mirror: ManuscriptMirror;
}

export function WorkspaceSidePanels({
  projectId,
  documents,
  selection,
  panels,
  docs,
  projectApi,
  liveWords,
  projectTotalWords,
  onRestored,
  onSearchSelect,
  onReplaceAll,
  folder,
  mirror,
}: WorkspaceSidePanelsProps) {
  const [referenceWidth, setReferenceWidth] = usePersistedState<number>(
    "builbook:reference-width",
    REFERENCE_WIDTH.initial,
    isWidth,
  );
  const { selected, setSelectedId } = selection;
  const { openPanels, inspectorTab, setInspectorTab, focusMode } = panels;
  const { project } = projectApi;

  return (
    <>
      {/* 우: 참고 — 이은 폴더의 설정 문서·그림·지도. 본문 바로 옆에 둔다. 왼쪽 가장자리를 끌어 너비를 바꾼다. */}
      {openPanels.reference && !focusMode && (
        <aside
          className={cn(SIDE_PANEL_FRAME, "relative overflow-hidden md:max-w-[calc(100vw-600px)]")}
          style={{ width: referenceWidth }}
        >
          <ResizeHandle
            width={referenceWidth}
            min={REFERENCE_WIDTH.min}
            max={REFERENCE_WIDTH.max}
            onChange={setReferenceWidth}
            label="참고 패널 너비"
            className="max-md:hidden"
          />
          <ReferencePanel projectId={projectId} folder={folder} mirror={mirror} />
        </aside>
      )}

      {/* 우: 인스펙터 (기본 접힘) — 정보 / 스냅샷 탭. 집중 모드에서는 숨김 */}
      {openPanels.inspector && !focusMode && (
        <aside className={cn(SIDE_PANEL, "w-[280px]")}>
          <div role="tablist" aria-label="인스펙터 탭" className="mb-12 flex gap-4">
            <button
              type="button"
              role="tab"
              id="inspector-tab-info"
              aria-controls="inspector-panel-info"
              aria-selected={inspectorTab === "info"}
              onClick={() => setInspectorTab("info")}
              className={
                inspectorTab === "info"
                  ? "rounded-md px-8 py-4 text-caption font-medium text-fg"
                  : "rounded-md px-8 py-4 text-caption text-fg-weak hover:text-fg"
              }
            >
              정보
            </button>
            <button
              type="button"
              role="tab"
              id="inspector-tab-snapshots"
              aria-controls="inspector-panel-snapshots"
              aria-selected={inspectorTab === "snapshots"}
              onClick={() => setInspectorTab("snapshots")}
              className={
                inspectorTab === "snapshots"
                  ? "rounded-md px-8 py-4 text-caption font-medium text-fg"
                  : "rounded-md px-8 py-4 text-caption text-fg-weak hover:text-fg"
              }
            >
              스냅샷
            </button>
          </div>
          {inspectorTab === "info" && (
            <div role="tabpanel" id="inspector-panel-info" aria-labelledby="inspector-tab-info">
            <Inspector
              doc={selected}
              onSaveSynopsis={docs.updateSynopsis}
              onSaveNote={docs.updateNote}
              onSaveStatus={docs.updateStatus}
              onSaveLabel={docs.updateLabel}
              labels={project?.labels}
              onSaveLabels={projectApi.updateLabels}
              onClearLabelFromDocuments={docs.clearLabelFromDocuments}
              currentWords={liveWords}
              onSaveDocGoal={docs.updateGoal}
              projectTotalWords={projectTotalWords}
              projectGoal={project?.goal}
              deadline={project?.deadline}
              onOpenGoals={() => panels.setGoalsOpen(true)}
            />
            </div>
          )}
          {inspectorTab === "snapshots" && (
            <div
              role="tabpanel"
              id="inspector-panel-snapshots"
              aria-labelledby="inspector-tab-snapshots"
            >
              {selected && selected.type === "DOC" ? (
                <SnapshotPanel doc={selected} onRestored={onRestored} />
              ) : (
                <p className="text-body-sm text-fg-weak">
                  본문 문서를 선택하면 스냅샷을 저장할 수 있어요.
                </p>
              )}
            </div>
          )}
        </aside>
      )}

      {/* 우: 집필 현황 — 오늘 분량·연속 집필일·최근 추이·회차별 분량 */}
      {openPanels.stats && !focusMode && (
        <aside className={cn(SIDE_PANEL, "w-[320px]")}>
          <StatsPanel
            projectId={projectId}
            documents={documents}
            dailyGoal={project?.dailyGoal}
            episodeGoal={project?.episodeGoal}
            projectGoal={project?.goal}
            projectWords={projectTotalWords}
            onOpenGoals={() => panels.setGoalsOpen(true)}
            onSelectDocument={setSelectedId}
          />
        </aside>
      )}

      {/* 우: 검색 — 제목·본문 검색, 결과 클릭 시 문서 선택 */}
      {openPanels.search && !focusMode && (
        <aside className={cn(SIDE_PANEL, "w-[300px] overflow-hidden")}>
          <SearchPanel
            documents={documents}
            onSelect={onSearchSelect}
            onReplaceAll={onReplaceAll}
          />
        </aside>
      )}

    </>
  );
}
