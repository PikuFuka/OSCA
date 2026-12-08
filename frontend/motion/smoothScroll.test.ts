import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  findScrollableContainer,
  installGlobalSmoothScroll,
  isTrackpadWheelEvent,
  normalizeWheelDelta,
} from './smoothScroll';

const mockScrollDimensions = (
  el: HTMLElement,
  dims: {
    scrollHeight?: number;
    clientHeight?: number;
    scrollWidth?: number;
    clientWidth?: number;
    scrollTop?: number;
    scrollLeft?: number;
  }
) => {
  if (dims.scrollHeight !== undefined) {
    Object.defineProperty(el, 'scrollHeight', { value: dims.scrollHeight, configurable: true });
  }
  if (dims.clientHeight !== undefined) {
    Object.defineProperty(el, 'clientHeight', { value: dims.clientHeight, configurable: true });
  }
  if (dims.scrollWidth !== undefined) {
    Object.defineProperty(el, 'scrollWidth', { value: dims.scrollWidth, configurable: true });
  }
  if (dims.clientWidth !== undefined) {
    Object.defineProperty(el, 'clientWidth', { value: dims.clientWidth, configurable: true });
  }
  if (dims.scrollTop !== undefined) el.scrollTop = dims.scrollTop;
  if (dims.scrollLeft !== undefined) el.scrollLeft = dims.scrollLeft;
};

describe('smoothScroll', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('distinguishes discrete mouse wheel ticks from precision laptop trackpad gestures', () => {
    const mouseWheel = new WheelEvent('wheel', { deltaY: 100, deltaMode: 0 });
    const mouseLineWheel = new WheelEvent('wheel', { deltaY: 3, deltaMode: 1 });
    const trackpadFine = new WheelEvent('wheel', { deltaY: 12, deltaMode: 0 });
    const trackpadDualAxis = new WheelEvent('wheel', { deltaX: 4, deltaY: 50, deltaMode: 0 });

    expect(isTrackpadWheelEvent(mouseWheel)).toBe(false);
    expect(isTrackpadWheelEvent(mouseLineWheel)).toBe(false);
    expect(isTrackpadWheelEvent(trackpadFine)).toBe(true);
    expect(isTrackpadWheelEvent(trackpadDualAxis)).toBe(true);
  });

  it('normalizes line/page deltaMode and Shift+Wheel horizontal scroll', () => {
    const lineEvent = new WheelEvent('wheel', { deltaY: 3, deltaMode: 1 });
    expect(normalizeWheelDelta(lineEvent, 1280, 800)).toEqual({ dx: 0, dy: 96 });

    const shiftHorizontal = new WheelEvent('wheel', { deltaY: 100, deltaMode: 0, shiftKey: true });
    expect(normalizeWheelDelta(shiftHorizontal, 1280, 800)).toEqual({ dx: 100, dy: 0 });
  });

  it('targets Sidebar nav container and respects overscroll-behavior-y: contain at boundaries', () => {
    const main = document.createElement('main');
    main.style.overflowY = 'auto';
    mockScrollDimensions(main, { scrollHeight: 2000, clientHeight: 800, scrollTop: 100 });

    const aside = document.createElement('aside');
    const nav = document.createElement('nav');
    nav.style.overflowY = 'auto';
    nav.style.overscrollBehaviorY = 'contain';
    mockScrollDimensions(nav, { scrollHeight: 1200, clientHeight: 600, scrollTop: 0 });

    const link = document.createElement('a');
    nav.appendChild(link);
    aside.appendChild(nav);
    document.body.appendChild(aside);
    document.body.appendChild(main);

    // Scrolling down inside sidebar nav targets nav directly
    const downResult = findScrollableContainer(link, 0, 100);
    expect(downResult?.element).toBe(nav);
    expect(downResult?.axis).toBe('y');

    // Scrolling up at top boundary of sidebar nav does NOT bleed into outer page
    const upAtTopResult = findScrollableContainer(link, 0, -100);
    expect(upAtTopResult).toBeNull();
  });

  it('smoothly glides scrollTop across animation frames and ignores Ctrl+Wheel zoom', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const main = document.createElement('main');
    main.style.overflowY = 'auto';
    mockScrollDimensions(main, { scrollHeight: 2000, clientHeight: 600, scrollTop: 0 });
    const child = document.createElement('div');
    main.appendChild(child);
    document.body.appendChild(main);

    const cleanup = installGlobalSmoothScroll();
    try {
      // Ctrl+Wheel zoom must not be intercepted
      const zoomEvent = new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, cancelable: true });
      child.dispatchEvent(zoomEvent);
      expect(zoomEvent.defaultPrevented).toBe(false);
      expect(rafCallbacks.length).toBe(0);

      // Standard mouse wheel smoothly interpolates over rAF frames
      const wheelEvent = new WheelEvent('wheel', { deltaY: 120, cancelable: true, bubbles: true });
      child.dispatchEvent(wheelEvent);
      expect(wheelEvent.defaultPrevented).toBe(true);
      expect(rafCallbacks.length).toBeGreaterThan(0);

      // Step several 16ms frames until glide progresses and settles toward 120px
      let timestamp = 16;
      for (let i = 0; i < 40 && rafCallbacks.length > 0; i++) {
        const cb = rafCallbacks.shift()!;
        cb(timestamp);
        timestamp += 16;
      }

      expect(main.scrollTop).toBeCloseTo(120, 0);
    } finally {
      cleanup();
    }
  });
});
