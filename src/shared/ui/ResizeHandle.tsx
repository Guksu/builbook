"use client";

import { useRef } from "react";
import { cn } from "./cn";

export interface ResizeHandleProps {
  /** 지금 너비(px). */
  width: number;
  min: number;
  max: number;
  onChange: (width: number) => void;
  /** 스크린리더용 이름(예: "참고 패널 너비"). */
  label: string;
  className?: string;
}

const STEP = 24;

/**
 * 오른쪽에 붙은 패널의 왼쪽 가장자리 손잡이 — 끌거나 좌우 화살표로 너비를 바꾼다.
 * 패널이 오른쪽에 있으므로 왼쪽으로 끌면 넓어진다.
 */
export function ResizeHandle({ width, min, max, onChange, label, className }: ResizeHandleProps) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  const clamp = (w: number) => Math.round(Math.min(max, Math.max(min, w)));

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={(e) => {
        drag.current = { startX: e.clientX, startWidth: width };
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        onChange(clamp(drag.current.startWidth + (drag.current.startX - e.clientX)));
      }}
      onPointerUp={(e) => {
        drag.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onChange(clamp(width + STEP));
        else if (e.key === "ArrowRight") onChange(clamp(width - STEP));
        else if (e.key === "Home") onChange(max);
        else if (e.key === "End") onChange(min);
        else return;
        e.preventDefault();
      }}
      className={cn(
        "absolute inset-y-0 left-0 z-10 w-6 cursor-col-resize touch-none",
        "after:absolute after:inset-y-0 after:left-0 after:w-2 after:bg-transparent",
        "hover:after:bg-border-strong focus-visible:outline-none focus-visible:after:bg-primary",
        className,
      )}
    />
  );
}
