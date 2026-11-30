import { useRef } from 'react';
import type { CSSProperties } from 'react';

interface WorkspaceSplitterProps {
  axis: 'x' | 'y';
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  onReset: () => void;
  style?: CSSProperties;
}

export function WorkspaceSplitter({
  axis,
  value,
  min,
  max,
  onChange,
  onReset,
  style,
}: WorkspaceSplitterProps) {
  const pointerStart = useRef<{ coordinate: number; value: number; size: number } | null>(null);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerStart.current = {
      coordinate: axis === 'x' ? event.clientX : event.clientY,
      value,
      size: axis === 'x' ? bounds.width : bounds.height,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    if (!start || start.size <= 0) return;
    const coordinate = axis === 'x' ? event.clientX : event.clientY;
    const delta = ((coordinate - start.coordinate) / start.size) * 100;
    onChange(Math.max(min, Math.min(max, start.value + delta)));
  };

  return (
    <div
      role="separator"
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-label="Resize workspace pane"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        pointerStart.current = null;
      }}
      onPointerCancel={() => {
        pointerStart.current = null;
      }}
      onDoubleClick={onReset}
      style={style}
      className={`group relative z-10 shrink-0 touch-none ${
        axis === 'x' ? 'w-4 cursor-col-resize' : 'h-4 cursor-row-resize'
      }`}
    >
      <span
        className={`absolute bg-[#2A2A2A] transition-colors group-hover:bg-[#007ACC] group-active:bg-[#007ACC] ${
          axis === 'x'
            ? 'inset-y-0 left-1/2 w-px -translate-x-1/2'
            : 'inset-x-0 top-1/2 h-px -translate-y-1/2'
        }`}
      />
    </div>
  );
}
