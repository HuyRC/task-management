import { useQuery } from '@tanstack/react-query';
import { fetchAnalytics } from '../api/analytics';

export const ANALYTICS_KEY = ['analytics'] as const;

export function useAnalytics() {
  return useQuery({
    queryKey: ANALYTICS_KEY,
    queryFn: fetchAnalytics,
    staleTime: 60_000,
  });
}
