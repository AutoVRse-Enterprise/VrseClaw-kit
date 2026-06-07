'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * A numeric size (px) backed by localStorage.
 * SSR-safe: starts at `initial` (matches server render), then hydrates from
 * storage in an effect after mount — so there's no hydration mismatch.
 *
 * Returns `[size, nudge, set]`:
 *   - `nudge(delta)` adds a signed pixel delta (used by drag handles)
 *   - `set(value)`   sets an absolute value (used for double-click reset)
 * Both clamp to [min, max].
 */
export function usePersistentSize(key: string, initial: number, min: number, max: number) {
  const [size, setSize] = useState(initial);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        const n = Number(raw);
        if (Number.isFinite(n)) setSize(clamp(n, min, max));
      }
    } catch { /* storage unavailable — keep default */ }
    // Only re-run if the storage key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    try { localStorage.setItem(key, String(size)); } catch { /* ignore */ }
  }, [key, size]);

  const nudge = useCallback((delta: number) => setSize((s) => clamp(s + delta, min, max)), [min, max]);
  const set = useCallback((v: number) => setSize(clamp(v, min, max)), [min, max]);

  return [size, nudge, set] as const;
}

/**
 * A drag-to-resize divider.
 *   - `axis="x"` → vertical bar, drag left/right to resize width
 *   - `axis="y"` → horizontal bar, drag up/down to resize height
 * `onDelta` receives the signed pixel delta along the axis (positive = right / down).
 * Double-click fires `onReset`. Uses pointer capture so the drag keeps tracking
 * even when the cursor leaves the thin handle.
 */
export function ResizeHandle({
  axis,
  onDelta,
  onReset,
  className = '',
}: {
  axis: 'x' | 'y';
  onDelta: (delta: number) => void;
  onReset?: () => void;
  className?: string;
}) {
  const dragging = useRef(false);
  const last = useRef(0);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragging.current = true;
    last.current = axis === 'x' ? e.clientX : e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize';
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const cur = axis === 'x' ? e.clientX : e.clientY;
    onDelta(cur - last.current);
    last.current = cur;
  };

  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  };

  return (
    <div
      role="separator"
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      className={`group relative z-10 flex-shrink-0 touch-none ${
        axis === 'x' ? 'w-1.5 cursor-col-resize' : 'h-1.5 cursor-row-resize'
      } ${className}`}
    >
      <div
        className={`absolute bg-white/10 transition-colors group-hover:bg-primary/50 group-active:bg-primary ${
          axis === 'x'
            ? 'inset-y-0 left-1/2 -translate-x-1/2 w-px group-hover:w-[2px]'
            : 'inset-x-0 top-1/2 -translate-y-1/2 h-px group-hover:h-[2px]'
        }`}
      />
    </div>
  );
}
