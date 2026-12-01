import { useState, useEffect, useRef } from 'react';
import { DURATION, prefersReducedMotion } from '../motion/tokens';

type Subscriber = {
  from: number;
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

    const easeProgress = progress === 1 ? 1 : 1 - Math.pow(1 - progress, 3);
    const nextValue = Math.round(sub.from + easeProgress * (sub.target - sub.from));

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
 * Defaults to DURATION.emphasis (460ms) from the central motion system.
 */
export const useCountUp = (target: number, duration: number = DURATION.emphasis) => {
  const [count, setCount] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    const cleanTarget = Number.isFinite(target) && target > 0 ? Math.floor(target) : 0;

    if (duration <= 0 || prefersReducedMotion() || cleanTarget === currentRef.current) {
      currentRef.current = cleanTarget;
      setCount(cleanTarget);
      return;
    }

    if (cleanTarget <= 0 && currentRef.current === 0) {
      setCount(0);
      return;
    }

    const sub: Subscriber = {
      from: currentRef.current,
      target: cleanTarget,
      duration,
      startTimestamp: null,
      lastEmittedAt: -Infinity,
      lastValue: currentRef.current,
      onUpdate: (val) => {
        currentRef.current = val;
        setCount(val);
      },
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
