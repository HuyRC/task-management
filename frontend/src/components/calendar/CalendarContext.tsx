import { createContext, useContext, type ReactNode } from 'react';
import type { TaskStatus } from '../../types';

export const DayBannerContext = createContext<ReactNode>(null);
export const CalendarToolbarContext = createContext<{
  actions: ReactNode;
  target: HTMLElement | null;
}>({ actions: null, target: null });

export interface CalendarActionsContextValue {
  onChangeStatus: (taskId: string, newStatus: TaskStatus) => void;
  onDeleteTask: (taskId: string, title: string) => void;
}

export const CalendarActionsContext = createContext<CalendarActionsContextValue>({
  onChangeStatus: () => {},
  onDeleteTask: () => {},
});

export function useCalendarActions() {
  return useContext(CalendarActionsContext);
}
