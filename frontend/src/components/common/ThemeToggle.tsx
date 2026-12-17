import MaterialIcon from './MaterialIcon';
import { useThemeStore } from '../../store/themeStore';
import { useTranslation } from 'react-i18next';

export interface ThemeToggleProps {
  className?: string;
  variant?: 'icon' | 'button' | 'segmented';
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

export function ThemeToggle({
  variant = 'icon',
  showLabel = true,
  size = 'md',
  className = '',
}: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useThemeStore();
  const { t } = useTranslation();

  const isDark = resolvedTheme === 'dark';
  const tooltipText = isDark
    ? t('theme.switch_to_light', 'Chuyển sang giao diện Sáng')
    : t('theme.switch_to_dark', 'Chuyển sang giao diện Tối');

  // VARIANT: SEGMENTED (2-segment Light / Dark switch)
  if (variant === 'segmented') {
    return (
      <div
        className={className}
        style={{
          display: 'flex',
          alignItems: 'center',
          background: 'var(--color-surface-2)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
          padding: '3px',
          gap: '3px',
          width: '100%',
        }}
        role="group"
        aria-label="Theme selection"
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '7px 12px',
            border: 'none',
            borderRadius: 'var(--radius-sm)',
            background: theme === 'light' ? 'var(--color-surface)' : 'transparent',
            color: theme === 'light' ? 'var(--color-accent)' : 'var(--color-text-muted)',
            fontWeight: theme === 'light' ? 600 : 500,
            fontSize: '12px',
            cursor: 'pointer',
            boxShadow: theme === 'light' ? 'var(--shadow-sm)' : 'none',
            transition: 'all 0.18s ease',
          }}
        >
          <MaterialIcon icon="LightModeOutlined" size={15} />
          <span>{t('theme.light', 'Sáng')}</span>
        </button>

        <button
          type="button"
          onClick={() => setTheme('dark')}
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '7px 12px',
            border: 'none',
            borderRadius: 'var(--radius-sm)',
            background: theme === 'dark' ? 'var(--color-surface)' : 'transparent',
            color: theme === 'dark' ? 'var(--color-accent)' : 'var(--color-text-muted)',
            fontWeight: theme === 'dark' ? 600 : 500,
            fontSize: '12px',
            cursor: 'pointer',
            boxShadow: theme === 'dark' ? 'var(--shadow-sm)' : 'none',
            transition: 'all 0.18s ease',
          }}
        >
          <MaterialIcon icon="DarkModeOutlined" size={15} />
          <span>{t('theme.dark', 'Tối')}</span>
        </button>
      </div>
    );
  }

  // VARIANT: ICON (Compact one-click icon button for Header & Sidebar)
  if (variant === 'icon') {
    const dim = size === 'sm' ? 32 : 36;
    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={tooltipText}
        aria-label={tooltipText}
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: `${dim}px`,
          height: `${dim}px`,
          borderRadius: 'var(--radius-md)',
          background: 'var(--color-surface-2)',
          border: '1px solid var(--color-border)',
          color: isDark ? '#fbbf24' : '#6366f1',
          cursor: 'pointer',
          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
          userSelect: 'none',
          flexShrink: 0,
          boxShadow: 'var(--shadow-xs)',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'var(--color-accent)';
          e.currentTarget.style.transform = 'scale(1.06)';
          e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'var(--color-border)';
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = 'var(--shadow-xs)';
        }}
      >
        <MaterialIcon icon={isDark ? 'LightModeOutlined' : 'DarkModeOutlined'} size={size === 'sm' ? 15 : 17} />
      </button>
    );
  }

  // VARIANT: BUTTON (Icon + text)
  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={tooltipText}
      aria-label={tooltipText}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: size === 'sm' ? '5px 10px' : '7px 12px',
        background: 'var(--color-surface-2)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        color: 'var(--color-text)',
        fontSize: size === 'sm' ? '12px' : '13px',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.18s ease',
        userSelect: 'none',
        flexShrink: 0,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-accent)';
        e.currentTarget.style.color = 'var(--color-accent)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--color-border)';
        e.currentTarget.style.color = 'var(--color-text)';
      }}
    >
      <MaterialIcon icon={isDark ? 'LightModeOutlined' : 'DarkModeOutlined'} size={15} />
      {showLabel && (
        <span>
          {isDark
            ? t('theme.light_mode', 'Giao diện Sáng')
            : t('theme.dark_mode', 'Giao diện Tối')}
        </span>
      )}
    </button>
  );
}

export default ThemeToggle;
