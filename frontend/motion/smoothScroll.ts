import { useEffect } from 'react';
import { prefersReducedMotion } from './tokens';

interface ContainerScrollState {
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  lastWrittenX: number;
  lastWrittenY: number;
  speed: number;
  savedInlineBehavior: string;
}

const LINE_HEIGHT_PX = 32;
const STOP_THRESHOLD_PX = 0.35;
const MOUSE_WHEEL_SPEED = 11.5; // Smooth, weighted glide for discrete mouse wheel detents
const TRACKPAD_SPEED = 24; // Crisp, immediate smoothing for precision laptop trackpads
const MAX_DT_SECONDS = 0.05; // Cap frame delta to 50ms on tab switch / hiccup
const KEYBOARD_SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

const isScrollableOverflow = (value: string): boolean =>
  value === 'auto' || value === 'scroll' || value === 'overlay';

const isContainedOverscroll = (value: string): boolean =>
  value === 'contain' || value === 'none';

/**
 * Classifies whether a wheel event came from a precision laptop trackpad
 * versus a discrete mouse wheel click.
 */
export const isTrackpadWheelEvent = (event: WheelEvent): boolean => {
  if (event.deltaMode !== 0) return false;
  const absX = Math.abs(event.deltaX);
  const absY = Math.abs(event.deltaY);
  // Simultaneous dual-axis input or fine sub-48px pixel deltas are trackpad gestures
  if (absX > 0 && absY > 0) return true;
  if (absY > 0 && absY < 48) return true;
  if (absX > 0 && absX < 48) return true;
  if (!Number.isInteger(event.deltaY) || !Number.isInteger(event.deltaX)) return true;
  return false;
};

/**
 * Normalizes WheelEvent deltas into pixels regardless of deltaMode.
 */
export const normalizeWheelDelta = (
  event: WheelEvent,
  viewportWidth: number,
  viewportHeight: number
): { dx: number; dy: number } => {
  let dx = event.deltaX;
  let dy = event.deltaY;

  // Shift + vertical mouse wheel scrolls horizontally
  if (event.shiftKey && dx === 0 && dy !== 0) {
    dx = dy;
    dy = 0;
  }

  if (event.deltaMode === 1) {
    dx *= LINE_HEIGHT_PX;
    dy *= LINE_HEIGHT_PX;
  } else if (event.deltaMode === 2) {
    dx *= Math.max(240, viewportWidth * 0.85);
    dy *= Math.max(240, viewportHeight * 0.85);
  }

  return { dx, dy };
};

const shouldSkipTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-native-scroll]')) return true;
  const tag = target.tagName;
  if (tag === 'SELECT' || tag === 'OPTION') return true;
  if (tag === 'INPUT' && (target as HTMLInputElement).type === 'number' && document.activeElement === target) {
    return true;
  }
  return false;
};

const getMaxScroll = (el: HTMLElement, axis: 'x' | 'y'): number =>
  axis === 'y'
    ? Math.max(0, el.scrollHeight - el.clientHeight)
    : Math.max(0, el.scrollWidth - el.clientWidth);

const canScrollInDirection = (
  el: HTMLElement,
  axis: 'x' | 'y',
  delta: number,
  activeStates: Map<HTMLElement, ContainerScrollState>
): boolean => {
  if (delta === 0) return false;
  const max = getMaxScroll(el, axis);
  if (max <= 1) return false;
  const state = activeStates.get(el);
  const pos = state ? (axis === 'y' ? state.targetY : state.targetX) : axis === 'y' ? el.scrollTop : el.scrollLeft;
  return delta > 0 ? pos < max - 0.5 : pos > 0.5;
};

/**
 * Finds the nearest scrollable container from the event target that can move in
 * the requested scroll direction, respecting `overscroll-behavior: contain` on
 * sidebars, modals, and nested scroll panels.
 */
export const findScrollableContainer = (
  startTarget: EventTarget | null,
  dx: number,
  dy: number,
  activeStates: Map<HTMLElement, ContainerScrollState> = new Map()
): { element: HTMLElement; axis: 'x' | 'y' } | null => {
  const primaryAxis: 'x' | 'y' = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
  const primaryDelta = primaryAxis === 'y' ? dy : dx;
  if (primaryDelta === 0) return null;

  let node: HTMLElement | null =
    startTarget instanceof HTMLElement
      ? startTarget
      : startTarget instanceof Node
      ? startTarget.parentElement
      : null;

  const docScroller = (document.scrollingElement || document.documentElement) as HTMLElement | null;

  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflow = primaryAxis === 'y' ? style.overflowY : style.overflowX;

    if (isScrollableOverflow(overflow) && getMaxScroll(node, primaryAxis) > 1) {
      if (canScrollInDirection(node, primaryAxis, primaryDelta, activeStates)) {
        return { element: node, axis: primaryAxis };
      }

      const overscroll = primaryAxis === 'y' ? style.overscrollBehaviorY : style.overscrollBehaviorX;
      if (isContainedOverscroll(overscroll) || isContainedOverscroll(style.overscrollBehavior)) {
        // Container intentionally traps scroll at its boundary (e.g. Sidebar nav, Modal)
        return null;
      }
    }

    node = node.parentElement;
  }

  if (docScroller && canScrollInDirection(docScroller, primaryAxis, primaryDelta, activeStates)) {
    return { element: docScroller, axis: primaryAxis };
  }

  return null;
};

/**
 * Installs a single document-level smooth wheel/trackpad scroll controller that
 * glides `<main>`, the Sidebar `<nav>`, modals, nested panels, tables, and root
 * pages smoothly across 60Hz–144Hz displays while respecting `prefers-reduced-motion`.
 */
export const installGlobalSmoothScroll = (): (() => void) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const activeStates = new Map<HTMLElement, ContainerScrollState>();
  let rafId: number | null = null;
  let lastFrameTime = 0;

  const releaseContainer = (el: HTMLElement) => {
    const state = activeStates.get(el);
    if (!state) return;
    el.style.scrollBehavior = state.savedInlineBehavior;
    activeStates.delete(el);
  };

  const cancelAll = () => {
    for (const el of Array.from(activeStates.keys())) {
      releaseContainer(el);
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTime = 0;
  };

  const tick = (now: number) => {
    rafId = null;
    const dt = lastFrameTime > 0 ? Math.min(MAX_DT_SECONDS, Math.max(0.004, (now - lastFrameTime) / 1000)) : 1 / 60;
    lastFrameTime = now;

    for (const [el, state] of Array.from(activeStates.entries())) {
      if (!el.isConnected) {
        activeStates.delete(el);
        continue;
      }

      // If programmatic code or a scrollbar drag jumped scrollTop/scrollLeft externally, yield immediately
      if (
        Math.abs(el.scrollTop - state.lastWrittenY) > 2.5 ||
        Math.abs(el.scrollLeft - state.lastWrittenX) > 2.5
      ) {
        releaseContainer(el);
        continue;
      }

      const maxX = getMaxScroll(el, 'x');
      const maxY = getMaxScroll(el, 'y');
      state.targetX = Math.max(0, Math.min(maxX, state.targetX));
      state.targetY = Math.max(0, Math.min(maxY, state.targetY));

      const factor = 1 - Math.exp(-state.speed * dt);
      state.currentX += (state.targetX - state.currentX) * factor;
      state.currentY += (state.targetY - state.currentY) * factor;

      const remainX = Math.abs(state.targetX - state.currentX);
      const remainY = Math.abs(state.targetY - state.currentY);

      if (remainX <= STOP_THRESHOLD_PX && remainY <= STOP_THRESHOLD_PX) {
        el.scrollLeft = state.targetX;
        el.scrollTop = state.targetY;
        releaseContainer(el);
        continue;
      }

      el.scrollLeft = state.currentX;
      el.scrollTop = state.currentY;
      state.lastWrittenX = el.scrollLeft;
      state.lastWrittenY = el.scrollTop;
    }

    if (activeStates.size > 0) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      lastFrameTime = 0;
    }
  };

  const ensureLoop = () => {
    if (rafId === null && activeStates.size > 0) {
      lastFrameTime = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const onWheel = (event: WheelEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
    if (prefersReducedMotion()) return;
    if (shouldSkipTarget(event.target)) return;

    const { dx, dy } = normalizeWheelDelta(event, window.innerWidth, window.innerHeight);
    if (dx === 0 && dy === 0) return;

    const resolved = findScrollableContainer(event.target, dx, dy, activeStates);
    if (!resolved) return;

    event.preventDefault();

    const { element: el, axis } = resolved;
    const isTrackpad = isTrackpadWheelEvent(event);
    const speed = isTrackpad ? TRACKPAD_SPEED : MOUSE_WHEEL_SPEED;
    const maxX = getMaxScroll(el, 'x');
    const maxY = getMaxScroll(el, 'y');

    let state = activeStates.get(el);
    if (!state) {
      const savedInlineBehavior = el.style.scrollBehavior;
      // Disable CSS scroll-behavior during rAF steps to avoid browser double-smoothing stutter
      el.style.scrollBehavior = 'auto';
      state = {
        targetX: el.scrollLeft,
        targetY: el.scrollTop,
        currentX: el.scrollLeft,
        currentY: el.scrollTop,
        lastWrittenX: el.scrollLeft,
        lastWrittenY: el.scrollTop,
        speed,
        savedInlineBehavior,
      };
      activeStates.set(el, state);
    } else {
      state.speed = speed;
    }

    if (axis === 'y') {
      const movingDelta = state.targetY - state.currentY;
      if (movingDelta !== 0 && Math.sign(dy) !== Math.sign(movingDelta)) {
        // Reversing direction snaps origin to current position for crisp, zero-lag reversals
        state.targetY = state.currentY + dy;
      } else {
        state.targetY += dy;
      }
      state.targetY = Math.max(0, Math.min(maxY, state.targetY));
    } else {
      const movingDelta = state.targetX - state.currentX;
      if (movingDelta !== 0 && Math.sign(dx) !== Math.sign(movingDelta)) {
        state.targetX = state.currentX + dx;
      } else {
        state.targetX += dx;
      }
      state.targetX = Math.max(0, Math.min(maxX, state.targetX));
    }

    ensureLoop();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (KEYBOARD_SCROLL_KEYS.has(event.key)) {
      cancelAll();
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointerdown', cancelAll, { passive: true });
  window.addEventListener('touchstart', cancelAll, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });

  return () => {
    cancelAll();
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('pointerdown', cancelAll);
    window.removeEventListener('touchstart', cancelAll);
    window.removeEventListener('keydown', onKeyDown);
  };
};

export const useGlobalSmoothScroll = (): void => {
  useEffect(() => installGlobalSmoothScroll(), []);
};
