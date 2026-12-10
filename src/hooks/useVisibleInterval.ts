'use client';

import { useEffect, useRef } from 'react';

/**
 * An interval that stops while the tab is hidden and refreshes on return.
 *
 * A poller left open in a background tab keeps hitting the API all night.
 * The callback is held in a ref so a caller can pass an inline function
 * without restarting the timer on every render.
 */
export function useVisibleInterval(callback: () => void, ms: number, enabled = true): void {
  const cb = useRef(callback);
  cb.current = callback;

  useEffect(() => {
    if (!enabled) return;
    const tick = () => { if (!document.hidden) cb.current(); };
    const id = window.setInterval(tick, ms);
    const onVisible = () => { if (!document.hidden) cb.current(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, ms]);
}
