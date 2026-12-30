import { useCallback, useRef, useState } from "react";

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("button, input, textarea, select, a, label, [data-no-drag]"));
}

/**
 * Smooth vertical drag-to-dismiss / drag-to-expand handler for bottom sheets.
 * Attach `dragHandlers` to the top handle / header container (with `touchAction: "none"`).
 */
export function useSheetDrag({
  onDismiss,
  onExpand,
  onCollapse,
  onTapHandle,
  isExpanded = false,
  dismissThreshold = 60,
  expandThreshold = 36,
  snapResize = false,
}: {
  onDismiss?: () => void;
  onExpand?: () => void;
  onCollapse?: () => void;
  onTapHandle?: () => void;
  isExpanded?: boolean;
  dismissThreshold?: number;
  expandThreshold?: number;
  /**
   * Peek/expanded sheets that follow the finger by resizing: `dragY` is the raw
   * offset, and pulling an expanded sheet down always returns to the peek state.
   */
  snapResize?: boolean;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const didDragRef = useRef(false);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (isInteractiveTarget(e.target)) return;
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
    didDragRef.current = false;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (startYRef.current === null) return;
      const dy = e.clientY - startYRef.current;
      if (Math.abs(dy) > 6) didDragRef.current = true;
      if (snapResize) {
        setDragY(Math.round(dy));
      } else if (dy < 0) {
        // Pulling upward: more travel when expandable, gentle rubber band otherwise
        const factor = onExpand && !isExpanded ? 0.55 : 0.16;
        setDragY(Math.max(-140, Math.round(dy * factor)));
      } else {
        // Pulling downward: track finger closely so the sheet feels responsive
        setDragY(Math.min(320, Math.round(dy * 0.92)));
      }
    },
    [onExpand, isExpanded, snapResize],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (startYRef.current === null) return;
      const dy = e.clientY - startYRef.current;
      const elapsedMs = Math.max(16, performance.now() - startTimeRef.current);
      const velocity = dy / elapsedMs; // px/ms, positive = downward
      startYRef.current = null;
      setDragging(false);
      setDragY(0);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      const fastDown = velocity > 0.45 && dy > 24;
      const fastUp = velocity < -0.45 && dy < -24;

      if (snapResize && isExpanded) {
        if (dy > expandThreshold || fastDown) onCollapse?.();
        else if (!didDragRef.current) onTapHandle?.();
      } else if (dy < -expandThreshold || fastUp) {
        onExpand?.();
      } else if (dy > dismissThreshold || fastDown) {
        if (isExpanded && onCollapse && dy < dismissThreshold * 2.4 && velocity < 1.1) {
          onCollapse();
        } else {
          onDismiss?.();
        }
      } else if (!didDragRef.current) {
        onTapHandle?.();
      }
    },
    [dismissThreshold, expandThreshold, isExpanded, onCollapse, onDismiss, onExpand, onTapHandle, snapResize],
  );

  const finishSurfaceDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (startYRef.current === null) return;
      if (!didDragRef.current) {
        startYRef.current = null;
        setDragging(false);
        setDragY(0);
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
        return;
      }
      finishDrag(e);
    },
    [finishDrag],
  );

  return {
    dragY,
    dragging,
    dragStyle: {
      transform: dragY !== 0 ? `translateY(${dragY}px)` : undefined,
      transition: dragging ? "none" : "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)",
    } as React.CSSProperties,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      style: { touchAction: "none" } as React.CSSProperties,
    },
    /** Same drag gestures on a larger surface, without toggling on a plain tap. */
    surfaceDragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishSurfaceDrag,
      onPointerCancel: finishSurfaceDrag,
      style: { touchAction: "none" } as React.CSSProperties,
    },
  };
}
