import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import TransitionWrapper from './TransitionWrapper';

describe('TransitionWrapper', () => {
  let rafQueue: FrameRequestCallback[];
  let nextRafId: number;

  const flushRaf = () => {
    const callbacks = rafQueue.splice(0, rafQueue.length);
    callbacks.forEach((cb) => cb(performance.now()));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    rafQueue = [];
    nextRafId = 1;

    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return nextRafId++;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the exact same skeleton DOM node mounted across the loading -> revealing crossfade', () => {
    const { container, rerender } = render(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Loading skeleton</div>}
      >
        <div data-testid="real">Loaded content</div>
      </TransitionWrapper>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    const initialSkeletonNode = screen.getByTestId('skel');
    expect(wrapper).toHaveAttribute('data-transition-phase', 'loading');
    expect(screen.queryByTestId('real')).not.toBeInTheDocument();

    // Flip isLoading -> false: enters preparing phase with BOTH content and the
    // exact same skeleton DOM node intact (no unmount/remount shimmer reset).
    rerender(
      <TransitionWrapper
        isLoading={false}
        skeleton={<div data-testid="skel">Loading skeleton</div>}
      >
        <div data-testid="real">Loaded content</div>
      </TransitionWrapper>
    );

    expect(wrapper).toHaveAttribute('data-transition-phase', 'preparing');
    expect(screen.getByTestId('skel')).toBe(initialSkeletonNode);
    expect(screen.getByTestId('real')).toBeInTheDocument();
    expect(screen.getByTestId('skel').parentElement).toHaveAttribute('aria-hidden', 'true');

    // Two animation frames prime frame 0 before triggering the GPU crossfade.
    act(() => flushRaf());
    expect(wrapper).toHaveAttribute('data-transition-phase', 'preparing');

    act(() => flushRaf());
    expect(wrapper).toHaveAttribute('data-transition-phase', 'revealing');
    expect(screen.getByTestId('skel')).toBe(initialSkeletonNode);

    // After the reveal duration, the skeleton unmounts cleanly.
    act(() => {
      vi.advanceTimersByTime(520);
    });

    expect(wrapper).toHaveAttribute('data-transition-phase', 'ready');
    expect(screen.queryByTestId('skel')).not.toBeInTheDocument();
    expect(screen.getByTestId('real')).toBeInTheDocument();
  });

  it('morphs container height smoothly when skeleton height differs from content height', () => {
    const { container, rerender } = render(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Tall skeleton</div>}
      >
        <div data-testid="real">Short empty state</div>
      </TransitionWrapper>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    const skeletonLayer = screen.getByTestId('skel').parentElement as HTMLElement;
    vi.spyOn(skeletonLayer, 'getBoundingClientRect').mockReturnValue({
      height: 800,
      width: 600,
      top: 0,
      left: 0,
      bottom: 800,
      right: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      if (this.classList.contains('transition-skeleton-layer')) {
        return { height: 800, width: 600, top: 0, left: 0, bottom: 800, right: 600, x: 0, y: 0, toJSON: () => {} };
      }
      if (this.classList.contains('transition-content-layer')) {
        return { height: 260, width: 600, top: 0, left: 0, bottom: 260, right: 600, x: 0, y: 0, toJSON: () => {} };
      }
      return originalRect.call(this);
    });

    rerender(
      <TransitionWrapper
        isLoading={false}
        skeleton={<div data-testid="skel">Tall skeleton</div>}
      >
        <div data-testid="real">Short empty state</div>
      </TransitionWrapper>
    );

    // Locked at skeleton height before paint.
    expect(wrapper.style.height).toBe('800px');

    act(() => flushRaf());
    act(() => flushRaf());

    // Gliding to content height during reveal.
    expect(wrapper).toHaveAttribute('data-transition-phase', 'revealing');
    expect(wrapper.style.height).toBe('260px');
    expect(wrapper.style.transition).toContain('height');

    // Released back to auto after completion.
    act(() => {
      vi.advanceTimersByTime(520);
    });

    expect(wrapper).toHaveAttribute('data-transition-phase', 'ready');
    expect(wrapper.style.height).toBe('');
    expect(wrapper.style.transition).toBe('');

    // Re-entering loading smoothly glides from content height back to skeleton height.
    rerender(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Tall skeleton</div>}
      >
        <div data-testid="real">Short empty state</div>
      </TransitionWrapper>
    );

    expect(wrapper).toHaveAttribute('data-transition-phase', 'loading');
    expect(wrapper.style.height).toBe('800px');
    expect(wrapper.style.transition).toContain('height');

    act(() => {
      vi.advanceTimersByTime(380);
    });

    expect(wrapper.style.height).toBe('');
  });

  it('applies subtleRise modifier during reveal and clears it on ready', () => {
    const { rerender } = render(
      <TransitionWrapper
        isLoading={true}
        subtleRise
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    rerender(
      <TransitionWrapper
        isLoading={false}
        subtleRise
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    const contentLayer = screen.getByTestId('real').parentElement as HTMLElement;
    expect(contentLayer).toHaveClass('transition-content-layer--preparing', 'transition-content-layer--rise');

    act(() => flushRaf());
    act(() => flushRaf());
    expect(contentLayer).toHaveClass('transition-content-layer--revealing', 'transition-content-layer--rise');

    act(() => {
      vi.advanceTimersByTime(520);
    });
    expect(contentLayer).toHaveClass('transition-content-layer--ready');
    expect(contentLayer).not.toHaveClass('transition-content-layer--rise');
  });

  it('cleanly resets if loading resumes mid-crossfade', () => {
    const { container, rerender } = render(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    const wrapper = container.firstElementChild as HTMLElement;

    rerender(
      <TransitionWrapper
        isLoading={false}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    act(() => flushRaf());
    act(() => flushRaf());
    expect(wrapper).toHaveAttribute('data-transition-phase', 'revealing');

    // New load triggered before crossfade finishes.
    rerender(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    expect(wrapper).toHaveAttribute('data-transition-phase', 'loading');
    expect(screen.getByTestId('skel')).toBeInTheDocument();
    expect(screen.queryByTestId('real')).not.toBeInTheDocument();
    expect(wrapper.style.height).toBe('');
  });

  it('skips crossfade phases when prefers-reduced-motion is enabled', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );

    const { container, rerender } = render(
      <TransitionWrapper
        isLoading={true}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    const wrapper = container.firstElementChild as HTMLElement;

    rerender(
      <TransitionWrapper
        isLoading={false}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Content</div>
      </TransitionWrapper>
    );

    expect(wrapper).toHaveAttribute('data-transition-phase', 'ready');
    expect(screen.queryByTestId('skel')).not.toBeInTheDocument();
    expect(screen.getByTestId('real')).toBeInTheDocument();
  });

  it('renders immediately in ready phase when mounted without loading', () => {
    const { container } = render(
      <TransitionWrapper
        isLoading={false}
        skeleton={<div data-testid="skel">Skeleton</div>}
      >
        <div data-testid="real">Already loaded</div>
      </TransitionWrapper>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute('data-transition-phase', 'ready');
    expect(screen.queryByTestId('skel')).not.toBeInTheDocument();
    expect(screen.getByTestId('real')).toBeInTheDocument();
  });
});
