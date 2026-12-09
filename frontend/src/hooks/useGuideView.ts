import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { create } from 'zustand';
import type { GuideView } from '../api/ai';

export const useGuideViewStore = create<{ active: { locationKey: string; view: GuideView } | null }>(() => ({
  active: null,
}));

export function useGuideView(view: GuideView | undefined) {
  const { key } = useLocation();

  useLayoutEffect(() => {
    if (!view) return;
    const active = { locationKey: key, view };
    useGuideViewStore.setState({ active });
    return () => {
      if (useGuideViewStore.getState().active === active) {
        useGuideViewStore.setState({ active: null });
      }
    };
  }, [key, view]);
}
