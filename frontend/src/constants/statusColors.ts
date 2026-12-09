export interface StatusBarStyle {
  bg: string;
  border: string;
  text: string;
  dot: string;
}

// Light theme event badge colors (100-level crisp fills, 900-level high-contrast text)
export const STATUS_BAR_STYLES: Record<string, StatusBarStyle> = {
  todo: {
    bg: '#dbeafe',
    border: '#93c5fd',
    text: '#1e3a8a',
    dot: '#2563eb',
  },
  in_progress: {
    bg: '#ffedd5',
    border: '#fdba74',
    text: '#7c2d12',
    dot: '#ea580c',
  },
  completed: {
    bg: '#d1fae5',
    border: '#6ee7b7',
    text: '#064e3b',
    dot: '#059669',
  },
  overdue: {
    bg: '#fecdd3',
    border: '#fda4af',
    text: '#881337',
    dot: '#e11d48',
  },
};
