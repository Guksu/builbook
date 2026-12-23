"use client";

import { useEffect } from "react";
import { ThemeProvider } from "next-themes";
import { ToastProvider } from "@shared/ui";

// 영감 서랍(AI 발상)이 localStorage에 평문으로 남겼을 수 있는 API 키. 기능과 함께 지우는 화면도
// 없어졌으므로(2026-12) 앱을 열 때 지운다. 다른 곳에 쓰이지 않는 값이다.
const LEFTOVER_AI_KEY = "builbook:ai-key";

function useRemoveLeftoverAiKey() {
  useEffect(() => {
    try {
      localStorage.removeItem(LEFTOVER_AI_KEY);
    } catch {
      /* 저장소를 못 쓰는 환경 — 남은 것도 없다 */
    }
  }, []);
}

// 클라이언트 전역 프로바이더: 테마(라이트/다크/시스템) + 토스트.
// 로컬 우선 구조 — 인증/세션 프로바이더 없음.
export function Providers({ children }: { children: React.ReactNode }) {
  useRemoveLeftoverAiKey();
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <ToastProvider>{children}</ToastProvider>
    </ThemeProvider>
  );
}
