import { useRef, useEffect, useCallback, useState } from 'react';

/**
 * Performance hook for batching rapid state updates.
 * Buffers updates in a ref and flushes to state max once per 100ms via requestAnimationFrame.
 * Prevents state update floods from WebSocket/polling.
 */
export function useBatchedUpdates<T>(initialData: T[], batchIntervalMs = 100) {
  const [state, setState] = useState<T[]>(initialData);
  const bufferRef = useRef<T[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastFlushRef = useRef<number>(Date.now());

  const addToBuffer = useCallback((item: T) => {
    bufferRef.current.push(item);
    const now = Date.now();

    // If enough time has passed or buffer is large, flush immediately
    if (now - lastFlushRef.current >= batchIntervalMs) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      flushBuffer();
    } else if (rafIdRef.current === null) {
      // Schedule flush on next RAF
      rafIdRef.current = requestAnimationFrame(() => {
        flushBuffer();
      });
    }
  }, [batchIntervalMs]);

  const flushBuffer = useCallback(() => {
    if (bufferRef.current.length > 0) {
      setState((prev) => [...bufferRef.current, ...prev]);
      bufferRef.current = [];
      lastFlushRef.current = Date.now();
    }
    rafIdRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  return { state, addToBuffer, flushBuffer };
}

/**
 * Alternative: useCallback wrapper to debounce setState calls.
 * Use when you want to batch multiple individual state updates.
 */
export function useDebouncedState<T>(initialValue: T, delayMs = 100) {
  const [state, setState] = useState(initialValue);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<T | null>(null);
  const hasPendingRef = useRef(false);

  const setDebouncedState = useCallback((newValue: T) => {
    pendingRef.current = newValue;
    hasPendingRef.current = true;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      if (hasPendingRef.current && pendingRef.current !== null) {
        setState(pendingRef.current);
        hasPendingRef.current = false;
      }
      timeoutRef.current = null;
    }, delayMs);
  }, [delayMs]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return [state, setDebouncedState] as const;
}
