import { useLayoutEffect, useRef } from 'react';

/**
 * Animates a floating indicator pill behind the active button inside a container
 * without triggering React re-renders or setState-in-effect warnings.
 */
export function useSlidingPill(activeKey: string | number) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const activeEl = container.querySelector<HTMLElement>('[data-active="true"]');
    if (!activeEl) {
      pill.style.opacity = '0';
      return;
    }

    pill.style.opacity = '1';
    pill.style.width = `${activeEl.offsetWidth}px`;
    pill.style.height = `${activeEl.offsetHeight}px`;
    pill.style.transform = `translate3d(${activeEl.offsetLeft}px, ${activeEl.offsetTop}px, 0)`;
  }, [activeKey]);

  return { containerRef, pillRef };
}
