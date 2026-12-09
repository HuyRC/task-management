import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Provides a two-step confirmation state that automatically resets after `timeoutMs`.
 */
export function useTwoStepConfirm(timeoutMs = 3000) {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const resetConfirm = useCallback(() => {
    clearTimer();
    setConfirmKey(null);
  }, [clearTimer]);

  const requestConfirm = useCallback(
    (key: string): boolean => {
      if (confirmKey !== key) {
        clearTimer();
        setConfirmKey(key);
        timerRef.current = setTimeout(() => {
          setConfirmKey(null);
          timerRef.current = null;
        }, timeoutMs);
        return false;
      }
      clearTimer();
      setConfirmKey(null);
      return true;
    },
    [clearTimer, confirmKey, timeoutMs]
  );

  return { confirmKey, requestConfirm, resetConfirm };
}
