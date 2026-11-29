import { useState, useEffect } from 'react';

type Subscriber = {
  target: number;
  duration: number;
  startTimestamp: number | null;
  lastEmittedAt: number;
  lastValue: number;
  onUpdate: (value: number) => void;
};

// 15ms interval tracks every 60Hz vsync frame (~16.6ms with jitter tolerance)
// while capping 120Hz/144Hz+ displays strictly to a locked 60fps cadence.
const FRAME_INTERVAL_60FPS_MS = 15;

const subscribers = new Set<Subscriber>();
let sharedRafId: number | null = null;

const tick = (timestamp: number) => {
  sharedRafId = null;

  for (const sub of Array.from(subscribers)) {
    if (sub.startTimestamp === null) {
      sub.startTimestamp = timestamp;
    }

    const progress = Math.min((timestamp - sub.startTimestamp) / sub.duration, 1);

    if (progress < 1 && timestamp - sub.lastEmittedAt < FRAME_INTERVAL_60FPS_MS) {
      continue;
    }

    const easeProgress = progress === 1 ? 1 : 1 - Math.pow(1 - progress, 5);
    const nextValue = Math.round(easeProgress * sub.target);

    if (nextValue !== sub.lastValue) {
      sub.lastValue = nextValue;
      sub.lastEmittedAt = timestamp;
      sub.onUpdate(nextValue);
    } else if (progress < 1) {
      sub.lastEmittedAt = timestamp;
    }

    if (progress >= 1) {
      subscribers.delete(sub);
    }
  }

  if (subscribers.size > 0 && sharedRafId === null) {
    sharedRafId = window.requestAnimationFrame(tick);
  }
};

const ensureScheduled = () => {
  if (sharedRafId === null && subscribers.size > 0) {
    sharedRafId = window.requestAnimationFrame(tick);
  }
};

/**
 * Coalesced count-up hook sharing a single requestAnimationFrame loop locked
 * to a 60fps ceiling across all active KPI and demographic counters.
 */
export const useCountUp = (target: number, duration: number = 680) => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const cleanTarget = Number.isFinite(target) && target > 0 ? Math.floor(target) : 0;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (cleanTarget <= 0 || duration <= 0 || prefersReducedMotion) {
      setCount(cleanTarget);
      return;
    }

    const sub: Subscriber = {
      target: cleanTarget,
      duration,
      startTimestamp: null,
      lastEmittedAt: -Infinity,
      lastValue: -1,
      onUpdate: setCount,
    };

    subscribers.add(sub);
    ensureScheduled();

    return () => {
      subscribers.delete(sub);
      if (subscribers.size === 0 && sharedRafId !== null) {
        window.cancelAnimationFrame(sharedRafId);
        sharedRafId = null;
      }
    };
  }, [target, duration]);

  return count;
};
