import { useState } from 'react';
import { useToastStore } from '../../store/toastStore';
import type { Toast, ToastType } from '../../store/toastStore';

const COLORS: Record<ToastType, { bg: string; border: string; color: string; iconBg: string; iconColor: string }> = {
  success: {
    bg: 'var(--color-surface)',
    border: 'var(--color-border)',
    color: 'var(--color-text)',
    iconBg: 'rgba(34, 197, 94, 0.12)',
    iconColor: '#22c55e',
  },
  error: {
    bg: 'var(--color-surface)',
    border: 'rgba(239, 68, 68, 0.35)',
    color: 'var(--color-text)',
    iconBg: 'rgba(239, 68, 68, 0.12)',
    iconColor: '#ef4444',
  },
  warning: {
    bg: 'var(--color-surface)',
    border: 'rgba(245, 158, 11, 0.35)',
    color: 'var(--color-text)',
    iconBg: 'rgba(245, 158, 11, 0.14)',
    iconColor: '#d97706',
  },
  info: {
    bg: 'var(--color-surface)',
    border: 'var(--color-border)',
    color: 'var(--color-text)',
    iconBg: 'var(--color-accent-muted)',
    iconColor: 'var(--color-accent)',
  },
};

function renderToastIcon(type: ToastType) {
  if (type === 'success') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (type === 'error') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="15" y1="9" x2="9" y2="15" />
        <line x1="9" y1="9" x2="15" y2="15" />
      </svg>
    );
  }
  if (type === 'warning') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) {
  const c = COLORS[toast.type];

  return (
    <div
      role="alert"
      style={{
        position: 'relative',
        width: '360px',
        maxWidth: 'calc(100vw - 32px)',
        background: c.bg,
        border: `1px solid ${c.border}`,
        borderRadius: '14px',
        padding: '12px 40px 12px 14px',
        boxShadow: 'var(--shadow-lg)',
        animation: 'toastSlideDown 0.24s cubic-bezier(0.16,1,0.3,1)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      }}
    >
      <span
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '9px',
          background: c.iconBg,
          color: c.iconColor,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {renderToastIcon(toast.type)}
      </span>

      <p style={{ margin: 0, fontSize: '13.5px', fontWeight: 500, color: c.color, lineHeight: 1.45, flex: 1 }}>
        {toast.message}
      </p>

      <button
        type="button"
        onClick={() => onRemove(toast.id)}
        aria-label="Đóng"
        style={{
          position: 'absolute',
          top: '10px',
          right: '10px',
          background: 'var(--color-surface-2)',
          border: '1px solid var(--color-border)',
          borderRadius: '6px',
          cursor: 'pointer',
          color: 'var(--color-text-muted)',
          fontSize: '12px',
          lineHeight: 1,
          width: '22px',
          height: '22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        ✕
      </button>
    </div>
  );
}

export default function ToastContainer() {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);
  const [hovered, setHovered] = useState(false);

  if (toasts.length === 0) return null;

  return (
    <>
      <style>{`
        @keyframes toastSlideDown {
          from { opacity: 0; transform: translateY(-16px) scale(0.95); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'fixed',
          top: '16px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '360px',
          maxWidth: 'calc(100vw - 32px)',
          height: hovered ? `${Math.min(toasts.length, 4) * 68}px` : '68px',
          zIndex: 9999,
          pointerEvents: 'none',
        }}
      >
        {toasts.map((t, index) => {
          // Newest toast is at the end of array -> offset 0 (on top)
          const offset = toasts.length - 1 - index;
          const isHidden = offset >= 3 && !hovered;
          const translateY = hovered ? offset * 64 : offset * 8;
          const scale = hovered ? 1 : Math.max(0.88, 1 - offset * 0.045);
          const opacity = isHidden ? 0 : hovered ? 1 : Math.max(0.55, 1 - offset * 0.16);

          return (
            <div
              key={t.id}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                zIndex: 100 - offset,
                transform: `translateY(${translateY}px) scale(${scale})`,
                transformOrigin: 'top center',
                opacity,
                pointerEvents: offset === 0 || hovered ? 'auto' : 'none',
                transition: 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease',
              }}
            >
              <ToastItem toast={t} onRemove={removeToast} />
            </div>
          );
        })}
      </div>
    </>
  );
}
