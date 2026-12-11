import { useSyncExternalStore } from 'react';

const MOBILE_VIEWPORT_QUERY = '(max-width: 768px)';
const listeners = new Set<() => void>();
let mediaQuery: MediaQueryList | undefined;

function getMediaQuery() {
  return mediaQuery ??= window.matchMedia(MOBILE_VIEWPORT_QUERY);
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  const media = getMediaQuery();
  if (listeners.size === 0) media.addEventListener('change', notifyListeners);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) media.removeEventListener('change', notifyListeners);
  };
}

const getSnapshot = () => getMediaQuery().matches;
const getServerSnapshot = () => false;

export function useMobileViewport() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
