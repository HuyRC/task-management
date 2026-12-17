import MaterialIcon from '../../common/MaterialIcon';
import styles from './QuickAiTaskBar.module.css';

export function SparkleIcon({ size = 16 }: { size?: number }) {
  return (
    <MaterialIcon icon="AutoAwesome" size={size} />
  );
}

export function SpinnerIcon({ size = 14 }: { size?: number }) {
  return (
    <MaterialIcon icon="DonutLarge" size={size} className={styles.spinningIcon} />
  );
}

export function TargetIcon({ size = 15 }: { size?: number }) {
  return (
    <MaterialIcon icon="TrackChanges" size={size} />
  );
}

export function CalendarIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="CalendarMonthOutlined" size={size} />
  );
}

export function FolderIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="FolderOutlined" size={size} />
  );
}

export function TagIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="LocalOfferOutlined" size={size} />
  );
}

export function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <MaterialIcon icon="Check" size={size} />
  );
}

export function CloseIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="Close" size={size} />
  );
}

export function ClockIcon({ size = 12 }: { size?: number }) {
  return (
    <MaterialIcon icon="AccessTime" size={size} />
  );
}

export function EditIcon({ size = 12 }: { size?: number }) {
  return (
    <MaterialIcon icon="EditOutlined" size={size} />
  );
}

export function TrashIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="DeleteOutlined" size={size} />
  );
}

export function ChevronDownIcon({ size = 11 }: { size?: number }) {
  return (
    <MaterialIcon icon="ExpandMore" size={size} />
  );
}

export function PlusIcon({ size = 11 }: { size?: number }) {
  return (
    <MaterialIcon icon="Add" size={size} />
  );
}

export function ImageIcon({ size = 15 }: { size?: number }) {
  return (
    <MaterialIcon icon="ImageOutlined" size={size} />
  );
}

export function MicIcon({ size = 15 }: { size?: number }) {
  return (
    <MaterialIcon icon="MicNone" size={size} />
  );
}

export function StopIcon({ size = 13 }: { size?: number }) {
  return (
    <MaterialIcon icon="Stop" size={size} />
  );
}

export function PlayIcon({ size = 9 }: { size?: number }) {
  return (
    <MaterialIcon icon="PlayArrow" size={size} />
  );
}

export function PauseIcon({ size = 9 }: { size?: number }) {
  return (
    <MaterialIcon icon="Pause" size={size} />
  );
}
