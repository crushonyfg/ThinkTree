import clsx from "clsx";
import type { MouseEvent as ReactMouseEvent } from "react";

export function ResizeHandle({
  onMouseDown,
  className
}: {
  onMouseDown: (event: ReactMouseEvent<HTMLDivElement>) => void;
  className?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      onMouseDown={onMouseDown}
      className={clsx("group relative w-3 shrink-0 cursor-col-resize touch-none", className)}
    >
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 rounded-full bg-moss/20 transition group-hover:bg-pine/55" />
    </div>
  );
}
