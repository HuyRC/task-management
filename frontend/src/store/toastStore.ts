import { create } from 'zustand';
import { toast as sonnerToast } from 'sonner';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastStore {
  toasts: Toast[];
  addToast: (message: string, type?: ToastType) => void;
  removeToast: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  addToast: (message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    set((state) => ({ toasts: [...state.toasts, { id, message, type }] }));
    // Auto-dismiss after 4 seconds
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },
  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

/** Convenience helpers synchronizing Zustand state with Sonner toast UI */
export const toast = {
  success: (msg: string) => {
    useToastStore.getState().addToast(msg, 'success');
    sonnerToast.success(msg);
  },
  error: (msg: string) => {
    useToastStore.getState().addToast(msg, 'error');
    sonnerToast.error(msg);
  },
  info: (msg: string) => {
    useToastStore.getState().addToast(msg, 'info');
    sonnerToast.info(msg);
  },
  warning: (msg: string) => {
    useToastStore.getState().addToast(msg, 'warning');
    sonnerToast.warning(msg);
  },
};
