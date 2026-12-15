import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface SlidingPillTrackProps {
  activeKey: string | number;
  className?: string;
  pillClassName?: string;
  role?: string;
  'aria-label'?: string;
  children: ReactNode;
}

/**
 * Renders a container with an animated floating indicator pill behind
 * whichever child has `data-active="true"`.
 */
export function SlidingPillTrack({
  activeKey,
  className = '',
  pillClassName = '',
  role,
  'aria-label': ariaLabel,
  children,
}: SlidingPillTrackProps) {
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

    const measure = () => {
      if (!activeEl.offsetWidth) return;
      pill.style.opacity = '1';
      pill.style.width = `${activeEl.offsetWidth}px`;
      pill.style.height = `${activeEl.offsetHeight}px`;
      pill.style.transform = `translate3d(${activeEl.offsetLeft}px, ${activeEl.offsetTop}px, 0)`;
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(activeEl);
    return () => observer.disconnect();
  }, [activeKey]);

  return (
    <div ref={containerRef} className={className} role={role} aria-label={ariaLabel}>
      <span ref={pillRef} className={pillClassName} aria-hidden="true" />
      {children}
    </div>
  );
}
