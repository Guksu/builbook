"use client";

// 작업실 화면 조립 — 상태·로직은 model/ 훅에, 그리기는 ui/ 컴포넌트에 있다.
// 여기서는 그 둘을 엮어 헤더 · 바인더 · 본문 · 우측 패널 · 오버레이 배치만 한다.

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { WorkspaceHeader, GoalBar } from "@widgets/workspace-header";
import { useCountUnit } from "@features/count-unit";
import { useTabGuard } from "@features/tab-guard";
import { useNotesMigration } from "@features/notes-to-cards";
import { useReferenceFolder, useManuscriptMirror } from "@features/reference-folder";
import { useDocuments } from "@entities/document";
import { useProject } from "@entities/project";
import { formatCount, pickCount } from "@shared/lib";
import { useToast } from "@shared/ui";
import { useWorkspaceSelection } from "../model/useWorkspaceSelection";
import { useWorkspacePanels } from "../model/useWorkspacePanels";
import { useDocumentActions } from "../model/useDocumentActions";
import { useWorkspaceShortcuts } from "../model/useWorkspaceShortcuts";
import { useWorkspaceProgress } from "../model/useWorkspaceProgress";
import { useSearchActions } from "../model/useSearchActions";
import { WorkspaceBinderPane } from "./WorkspaceBinderPane";
import { WorkspaceMain } from "./WorkspaceMain";
import { WorkspaceSidePanels } from "./WorkspaceSidePanels";
import { WorkspaceOverlays } from "./WorkspaceOverlays";

export function WorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const docs = useDocuments(id);
  const { documents, isLoading, error } = docs;
  const projectApi = useProject(id);
  const { project } = projectApi;
  // 옛 리서치 노트가 있으면 바인더 카드로 옮긴다(한 번만).
  useNotesMigration(id);
  const [unit] = useCountUnit();

  const selection = useWorkspaceSelection(id, documents);
  const { selectedId, setSelectedId, selected } = selection;
  const liveWords = pickCount(selection.liveMeasure, unit);
  // 같은 문서를 다른 탭에서도 열었으면 경고(자동저장이 서로 덮어쓰는 사고 예방).
  // 탭 가드는 자동저장 충돌 방지용 — 폴더(연속 보기)에는 걸지 않는다.
  const tabConflict = useTabGuard(selected?.type === "DOC" ? selectedId : null);

  const panels = useWorkspacePanels(id);
  const { openPanels, panelSetters, focusMode } = panels;

  // 작품에 이은 컴퓨터 폴더 — 참고 패널이 읽고, 켜 두면 저장할 때 원고를 그 폴더의 md로도 쓴다.
  const folder = useReferenceFolder(id);
  const mirror = useManuscriptMirror({ projectId: id, folder, documents, loaded: !isLoading && !error });
  // 원고 쓰기가 켜져 있는데 브라우저가 다시 허락을 받으라고 하면(브라우저를 다시 연 뒤) 알린다 —
  // 참고 패널을 닫아 두면 멈춘 줄 모르고 쓰게 된다.
  const { toast } = useToast();
  const { grant } = folder;
  useEffect(() => {
    if (!mirror.paused) return;
    toast("원고를 폴더에도 쓰려면 허락이 필요해요.", "warning", {
      label: "허락하기",
      onClick: () => void grant(),
    });
  }, [mirror.paused, toast, grant]);

  const {
    reloadToken,
    handleCreate,
    handleRestored,
    handleMove,
    handleMoveToParent,
    handleMoveManyToParent,
  } = useDocumentActions({
    documents,
    createDocument: docs.createDocument,
    moveDocument: docs.moveDocument,
    reorderSiblings: docs.reorderSiblings,
    mutateDocuments: docs.mutate,
    setSelectedId,
  });

  const search = useSearchActions({
    documents,
    selectedId,
    setSelectedId,
    closeSearch: () => panelSetters.search(false),
    reloadEditors: handleRestored,
  });

  const { quickOpen, setQuickOpen } = useWorkspaceShortcuts({
    documents,
    selectedId,
    updateStatus: docs.updateStatus,
    onTogglePanel: (key) => panelSetters[key]((v) => !v),
  });

  const { projectTotalWords, focusProgress, projectProgress, todayProgress, pace } =
    useWorkspaceProgress({
      projectId: id,
      documents,
      selected,
      liveWords,
      unit,
      project,
    });

  return (
    <div className="flex h-screen flex-col">
      {/* 상단 바 — 집중 모드에서는 숨김(에디터는 그대로 유지) */}
      {!focusMode && (
        <WorkspaceHeader
          projectTitle={project?.title}
          onRenameProject={projectApi.renameProject}
          totalLabel={formatCount(projectTotalWords, unit)}
          openPanels={openPanels}
          onTogglePanel={(key) => panelSetters[key]((v) => !v)}
          onOpenPreview={() => panels.setPreviewOpen(true)}
          previewDisabled={!selected || selected.type !== "DOC"}
          onOpenExport={() => panels.setExportOpen(true)}
          onEnterFocus={() => panels.setFocusMode(true)}
          onOpenGoals={() => panels.setGoalsOpen(true)}
          onToggleBinder={() => panels.setBinderOpen((v) => !v)}
          binderOpen={panels.binderOpen}
          goalSlot={
            <GoalBar
              project={projectProgress}
              today={todayProgress}
              pace={pace}
              unit={unit}
              onClick={() => panels.setGoalsOpen(true)}
            />
          }
        />
      )}

      <div className="flex min-h-0 flex-1">
        <WorkspaceBinderPane
          projectId={id}
          documents={documents}
          selection={selection}
          panels={panels}
          docs={docs}
          project={project}
          onCreate={handleCreate}
          onMove={handleMove}
          onMoveToParent={handleMoveToParent}
          onMoveManyToParent={handleMoveManyToParent}
        />

        {/* 중: 에디터 */}
        <WorkspaceMain
          projectId={id}
          documents={documents}
          selection={selection}
          panels={panels}
          docs={docs}
          isLoading={isLoading}
          error={error}
          tabConflict={tabConflict}
          reloadToken={reloadToken}
          liveWords={liveWords}
          unit={unit}
          focusProgress={focusProgress}
          findRequest={search.findRequest}
        />

        <WorkspaceSidePanels
          projectId={id}
          documents={documents}
          selection={selection}
          panels={panels}
          docs={docs}
          projectApi={projectApi}
          liveWords={liveWords}
          projectTotalWords={projectTotalWords}
          onRestored={handleRestored}
          onSearchSelect={search.openResult}
          onReplaceAll={search.replaceAll}
          folder={folder}
          mirror={mirror}
        />
      </div>

      <WorkspaceOverlays
        documents={documents}
        selection={selection}
        panels={panels}
        projectApi={projectApi}
        quickOpen={quickOpen}
        setQuickOpen={setQuickOpen}
        projectTotal={projectTotalWords}
        todayWritten={todayProgress.current}
      />
    </div>
  );
}
