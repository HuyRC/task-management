import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import MaterialIcon from '../common/MaterialIcon';
import { createPortal } from 'react-dom';
import styles from './TaskFormDropdown.module.css';

export interface TaskFormDropdownOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface TaskFormDropdownProps {
  id: string;
  value: string;
  options: TaskFormDropdownOption[];
  onChange: (value: string) => void;
}

export default function TaskFormDropdown({ id, value, options, onChange }: TaskFormDropdownProps) {
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const open = menuStyle !== null;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  const positionMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const inset = 12;
    const gap = 4;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const minTop = viewportTop + inset;
    const maxBottom = viewportBottom - inset;
    const below = Math.max(minTop, rect.bottom + gap);
    const above = Math.min(maxBottom, rect.top - gap);
    const spaceBelow = maxBottom - below;
    const spaceAbove = above - minTop;
    const desiredHeight = Math.min(options.length * 44 + 12, 264);
    const opensAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.min(desiredHeight, opensAbove ? spaceAbove : spaceBelow);
    if (maxHeight <= 0 || viewportWidth <= inset * 2) {
      setMenuStyle(null);
      return;
    }

    const width = Math.min(Math.max(rect.width, 180), viewportWidth - inset * 2);
    const left = Math.min(Math.max(rect.left, viewportLeft + inset), viewportLeft + viewportWidth - width - inset);
    setMenuStyle({
      top: opensAbove ? undefined : below,
      bottom: opensAbove ? window.innerHeight - above : undefined,
      left,
      width,
      maxHeight,
      zIndex: trigger.closest('[data-quickai-detail="true"]') ? 10060 : undefined,
    });
  }, [options.length]);

  const toggle = () => {
    if (open) setMenuStyle(null);
    else positionMenu();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node) && !triggerRef.current?.contains(event.target as Node)) {
        setMenuStyle(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setMenuStyle(null);
      triggerRef.current?.focus({ preventScroll: true });
    };
    const onScroll = (event: Event) => {
      // Keep the menu open while its own options list is being scrolled.
      if (menuRef.current?.contains(event.target as Node)) return;
      setMenuStyle(null);
    };
    const viewport = window.visualViewport;
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    viewport?.addEventListener('resize', positionMenu);
    viewport?.addEventListener('scroll', positionMenu);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      viewport?.removeEventListener('resize', positionMenu);
      viewport?.removeEventListener('scroll', positionMenu);
    };
  }, [open, positionMenu]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`form-select ${styles.trigger}`}
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span>{selected?.icon} {selected?.label ?? ''}</span>
        <MaterialIcon icon="ExpandMore" size={16} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>
      {menuStyle && createPortal(
        <div
          ref={menuRef}
          className={styles.menu}
          data-picker-dropdown="true"
          style={menuStyle}
          role="listbox"
          aria-labelledby={id}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              className={`${styles.option} ${option.value === value ? styles.selected : ''}`}
              onClick={() => { onChange(option.value); setMenuStyle(null); }}
            >
              {option.icon} {option.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
