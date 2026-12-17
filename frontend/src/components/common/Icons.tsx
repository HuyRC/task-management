import MaterialIcon, { type MaterialIconName } from './MaterialIcon';
import type { SVGProps } from 'react';
import type { TaskPriority } from '../../types';

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

export function EditIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="EditOutlined" size={size} className={className} {...props} />
  );
}

export function TrashIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="DeleteOutlined" size={size} className={className} {...props} />
  );
}

export function FolderIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="FolderOutlined" size={size} className={className} {...props} />
  );
}

export function ArchiveIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="ArchiveOutlined" size={size} className={className} {...props} />
  );
}

export function RestoreIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="Restore" size={size} className={className} {...props} />
  );
}

export function ListIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="FormatListBulleted" size={size} className={className} {...props} />
  );
}

export function KanbanIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="ViewKanbanOutlined" size={size} className={className} {...props} />
  );
}

const PRIORITY_ICONS = {
  high: 'KeyboardDoubleArrowUp',
  medium: 'DragHandle',
  low: 'ExpandMore',
} as const;

export function PriorityIcon({ priority, size = 14 }: { priority: TaskPriority; size?: number }) {
  return <MaterialIcon icon={PRIORITY_ICONS[priority]} size={size} />;
}

export function BrandLogo({ size = 28, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="brandLogoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#14b8a6" />
          <stop offset="0.5" stopColor="#0d9488" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
        <linearGradient id="brandLogoBorder" x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id="brandGlassGrad" x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      {/* Outer rounded squircle with vivid indigo-violet gradient */}
      <rect width="32" height="32" rx="9" fill="url(#brandLogoGrad)" />
      {/* Glossy top-lit border */}
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="url(#brandLogoBorder)" strokeWidth="1" />
      {/* Subtle frosted task card shape */}
      <rect x="6" y="6" width="20" height="20" rx="5.5" fill="url(#brandGlassGrad)" stroke="white" strokeWidth="0.8" strokeOpacity="0.25" />
      {/* Crisp, modern checkmark */}
      <path
        d="M10.5 16.5L14.2 20.2L21.5 12"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RepeatIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="Repeat" size={size} className={className} {...props} />
  );
}

export function CalendarIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="CalendarMonthOutlined" size={size} className={className} {...props} />
  );
}

export function NotificationBellIcon({
  size = 18,
  count = 0,
}: {
  size?: number;
  count?: number;
}) {
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <MaterialIcon icon="NotificationsNone" size={size} />
      {count > 0 && (
        <span
          style={{
            position: 'absolute',
            top: '-6px',
            right: '-7px',
            minWidth: '17px',
            height: '17px',
            padding: '0 4px',
            borderRadius: '999px',
            background: '#ef4444',
            color: '#ffffff',
            border: '2px solid var(--color-sidebar-bg)',
            fontSize: '10px',
            fontWeight: 700,
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
          }}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </span>
  );
}

export function SparklesIcon({ size = 13, className, ...props }: IconProps) {
  return (
    <MaterialIcon icon="AutoAwesome" size={size} className={className} {...props} />
  );
}

const REASON_ICONS: Readonly<Partial<Record<string, MaterialIconName>>> = {
  study: 'MenuBook',
  deep_work: 'TrackChanges',
  sport: 'MonitorHeartOutlined',
  errand: 'TaskAlt',
  social: 'GroupsOutlined',
  relax: 'LocalCafeOutlined',
  history: 'ShowChart',
  tag: 'LocalOfferOutlined',
  calendar: 'CalendarMonthOutlined',
  sunrise: 'WbTwilight',
  sun: 'LightModeOutlined',
  sunset: 'WbTwilight',
  moon: 'DarkModeOutlined',
  clock: 'AccessTime',
};

export function ReasonChipSvg({
  icon,
  size = 12,
  className,
}: {
  icon: string;
  size?: number;
  className?: string;
}) {
  const name = Object.hasOwn(REASON_ICONS, icon) ? REASON_ICONS[icon] : undefined;
  return <MaterialIcon icon={name ?? 'AutoAwesome'} size={size} className={className} />;
}
