import { useEffect, useState } from 'react';
import { DURATION, shouldAnimate } from './tokens';

export type PresenceState = 'open' | 'closed';

/**
 * Keeps an element mounted long enough to play its exit animation.
 *
 * - `mounted`: render the element while true.
 * - `state`: put on the element as `data-state` so CSS picks enter vs exit
 *   keyframes (`[data-state='open']` / `[data-state='closed']`).
 *
 * Opening is synchronous (decided during render) so the first committed frame
 * already carries `data-state="open"`. When motion is disabled, the exit
 * resolves immediately.
 */
export const usePresence = (open: boolean, exitMs: number = DURATION.base) => {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<PresenceState>(open ? 'open' : 'closed');

  if (open && !mounted) {
    setMounted(true);
  }
  if (open && state !== 'open') {
    setState('open');
  } else if (!open && state !== 'closed') {
    setState('closed');
  }

  const animate = shouldAnimate();
  // Without motion there is nothing to wait for: unmount in the same render.
  if (!open && mounted && !animate) {
    setMounted(false);
  }

  useEffect(() => {
    if (open || !mounted || !animate) return;
    const timer = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [open, mounted, exitMs, animate]);

  return { mounted, state, isExiting: mounted && !open };
};
