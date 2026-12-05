import React, { useCallback, useEffect, useRef, useState } from 'react';

interface DividerProps {
  onDragDelta: (deltaPx: number) => void;
  ariaLabel: string;
}

export const VerticalSplitHandle: React.FC<DividerProps> = ({
  onDragDelta,
  ariaLabel,
}) => {
  const [dragging, setDragging] = useState(false);
  const lastXRef = useRef<number>(0);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    lastXRef.current = e.clientX;
    setDragging(true);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const delta = e.clientX - lastXRef.current;
      if (delta !== 0) {
        lastXRef.current = e.clientX;
        onDragDelta(delta);
      }
    };
    const onUp = () => setDragging(false);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, onDragDelta]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      tabIndex={0}
      onMouseDown={handleMouseDown}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onDragDelta(-20);
        if (e.key === 'ArrowRight') onDragDelta(20);
      }}
      className={`group relative w-1.5 shrink-0 cursor-col-resize select-none transition-colors ${
        dragging
          ? 'bg-amber-600/70 dark:bg-amber-500/70'
          : 'bg-slate-200 hover:bg-amber-600/50 dark:bg-slate-800 dark:hover:bg-amber-500/50'
      }`}
    >
      <div className="absolute inset-y-0 -left-1 -right-1" />
    </div>
  );
};
