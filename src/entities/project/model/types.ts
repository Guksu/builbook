import type { ProjectLabel } from "../lib/labels";

// Project 엔티티 모델 (로컬 우선 · IndexedDB 저장). 로그인 없음 → owner 개념 없음.
// 옛 레코드에는 여기 없는 필드(genre·aiModel·relationLayout·relationTypeColors — 2026-12에 뺀 기능)가
// 남아 있을 수 있다. 저장할 때는 기존 레코드를 펼쳐서 쓰고, 모르는 필드를 지우지 않는다.
export interface CompilePreset {
  id: string;
  name: string;
  /** 옵션 모양은 features/export-document가 정한다 — entities는 저장만 한다. */
  options: {
    fromEpisode: number | null;
    toEpisode: number | null;
    separator: "none" | "blank" | "stars";
    includeTitles: boolean;
    includeFolders: boolean;
    includeProjectTitle: boolean;
  };
}

export interface Project {
  id: string;
  title: string;
  description: string | null;
  // 작품 단위 목표 단어 수(선택). 미설정 시 undefined — 기존 레코드 호환.
  goal?: number;
  // 하루 목표 단어 수(선택). 집필 현황의 '오늘' 진행률 기준.
  dailyGoal?: number;
  // 회차 한 편의 목표 분량(공백 포함 글자 수, 선택). 연재 플랫폼 기준 5,500자 등.
  episodeGoal?: number;
  // 마감일(로컬 YYYY-MM-DD, 선택). 작품 목표와 함께 "하루 N자" 페이스를 계산한다.
  deadline?: string;
  // 작품별 라벨 목록(선택). 미설정이면 기본 라벨(DEFAULT_LABELS)을 쓰는 것으로 본다 —
  // 기존 레코드에 필드를 채워 넣지 않는다.
  labels?: ProjectLabel[];
  // 컴파일(내보내기) 프리셋(선택) — 이름 + 옵션. 백업에 함께 담긴다.
  compilePresets?: CompilePreset[];
  // 리서치 노트를 바인더 카드로 옮겼는가(2026-10, features/notes-to-cards). 옮긴 뒤에는 다시 옮기지 않는다.
  notesMigrated?: boolean;
  createdAt: string;
  updatedAt: string;
}
