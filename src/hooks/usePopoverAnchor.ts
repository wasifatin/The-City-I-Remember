import { useLayoutEffect, useState, type RefObject } from 'react';

export interface PopoverCoords {
  top: number;
  right: number;
  left?: number;
  maxHeight: number;
}

/**
 * Computes viewport-clamped coordinates for a portaled popover so it never clips
 * inside overflow-x scrolling bars or gets trapped in lower z-index stacking contexts.
 */
export function usePopoverAnchor(
  open: boolean,
  triggerRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: { preferredWidth?: number; align?: 'left' | 'right'; gap?: number } = {}
): PopoverCoords | null {
  const { preferredWidth = 300, align = 'right', gap = 8 } = options;
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return undefined;
    }

    const compute = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;
      const top = Math.min(Math.max(margin, rect.bottom + gap), vh - 120);
      const maxHeight = Math.max(180, vh - top - margin);

      if (vw < 640) {
        setCoords({ top, left: margin, right: margin, maxHeight });
        return;
      }

      if (align === 'left') {
        const clampedLeft = Math.min(Math.max(margin, rect.left), vw - preferredWidth - margin);
        setCoords({ top, left: clampedLeft, right: margin, maxHeight });
      } else {
        const desiredRight = vw - rect.right;
        const clampedRight = Math.min(Math.max(margin, desiredRight), vw - preferredWidth - margin);
        setCoords({ top, right: clampedRight, maxHeight });
      }
    };

    compute();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('resize', compute, { passive: true });
    window.addEventListener('scroll', compute, true);
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', compute);
      window.removeEventListener('scroll', compute, true);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, triggerRef, popoverRef, onClose, preferredWidth, align, gap]);

  return coords;
}
