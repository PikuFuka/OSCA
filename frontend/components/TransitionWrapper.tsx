import React, { useLayoutEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface TransitionWrapperProps {
  isLoading: boolean;
  skeleton?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /**
   * Controls whether content that mounts already loaded (never showed a
   * skeleton) plays a gentle fade-in. Skeleton -> content transitions always
   * crossfade smoothly regardless of this flag.
   */
  animateContent?: boolean;
  /**
   * Adds a whisper-soft 3px vertical micro-settle on incoming content during
   * skeleton reveal. Best for in-card tables, lists, and KPI bodies whose
   * outer card border stays motionless outside the wrapper.
   */
  subtleRise?: boolean;
}

type TransitionPhase = 'loading' | 'preparing' | 'revealing' | 'ready';

// Apple/iOS-style deceleration curves calibrated for zero brightness dip:
// - Incoming content reaches full opacity ahead of the dissolving skeleton
//   (300ms ease-out vs 440ms deceleration), keeping combined surface coverage
//   >= 96% with no gray flicker.
// - Container height morphs smoothly in BOTH directions (skeleton -> content
//   and content -> skeleton on search/filter/tab reloads).
const REVEAL_DURATION_MS = 460;
const RELOAD_HEIGHT_DURATION_MS = 320;
const REVEAL_SAFETY_BUFFER_MS = 50;
const HEIGHT_DIFF_THRESHOLD_PX = 2;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const setVerticalClip = (el: HTMLElement) => {
  const supportsClip =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('overflow-y', 'clip');

  if (supportsClip) {
    el.style.overflowY = 'clip';
  } else {
    el.style.overflow = 'hidden';
  }
};

const clearContainerTransitionStyles = (el: HTMLElement | null) => {
  if (!el) return;
  el.style.height = '';
  el.style.overflowY = '';
  el.style.overflow = '';
  el.style.transition = '';
};

/**
 * Smooth, zero-snap crossfade wrapper between skeleton loading and content.
 *
 * Key guarantees:
 * 1. Single persistent DOM tree — the skeleton node is never unmounted and
 *    remounted when `isLoading` flips `true -> false`, so shimmer waves never
 *    reset; instead, the shimmer highlight softly extinguishes while the
 *    skeleton flattens into a single composited layer and dissolves.
 * 2. Two-frame GPU-primed handoff — real content mounts silently behind the
 *    opaque skeleton on frame 0 (completing heavy React/SVG/Recharts layout
 *    with child CSS animations paused), then all layers animate in sync from
 *    frame 1 with zero dropped frames.
 * 3. Bidirectional height morph — smoothly glides container height between
 *    skeleton and content on both initial reveal and subsequent reloads.
 */
export const TransitionWrapper: React.FC<TransitionWrapperProps> = ({
  isLoading,
  skeleton,
  children,
  className = '',
  animateContent = true,
  subtleRise = false,
}) => {
  const [phase, setPhase] = useState<TransitionPhase>(isLoading ? 'loading' : 'ready');
  const [isReloading, setIsReloading] = useState(false);
  const [cameFromSkeleton, setCameFromSkeleton] = useState(isLoading);

  const containerRef = useRef<HTMLDivElement>(null);
  const skeletonRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastSkeletonHeightRef = useRef<number>(0);
  const lastContentHeightRef = useRef<number>(0);
  const isHeightLockedRef = useRef<boolean>(false);

  // Derive phase synchronously during render so React never commits an
  // intermediate frame that unmounts the skeleton before the crossfade begins.
  if (isLoading && phase !== 'loading') {
    setPhase('loading');
    setIsReloading(true);
    setCameFromSkeleton(true);
  } else if (!isLoading && phase === 'loading') {
    setPhase(prefersReducedMotion() ? 'ready' : 'preparing');
  }

  useLayoutEffect(() => {
    const container = containerRef.current;

    if (phase === 'loading') {
      isHeightLockedRef.current = false;

      const skeletonEl = skeletonRef.current;
      if (!skeletonEl) {
        clearContainerTransitionStyles(container);
        return;
      }

      const recordSkeletonHeight = () => {
        const height = skeletonEl.getBoundingClientRect().height;
        if (height > 0) lastSkeletonHeightRef.current = height;
      };

      const targetSkeletonHeight = Math.round(skeletonEl.getBoundingClientRect().height);
      if (targetSkeletonHeight > 0) {
        lastSkeletonHeightRef.current = targetSkeletonHeight;
      }

      // Smoothly glide height when re-entering loading from loaded content
      // (e.g., searching, paginating, or switching tabs).
      let reloadHeightTimer: number | null = null;
      const prevContentHeight = Math.round(lastContentHeightRef.current);
      if (
        isReloading &&
        !prefersReducedMotion() &&
        container &&
        prevContentHeight > 0 &&
        targetSkeletonHeight > 0 &&
        Math.abs(prevContentHeight - targetSkeletonHeight) > HEIGHT_DIFF_THRESHOLD_PX
      ) {
        container.style.transition = 'none';
        container.style.height = `${prevContentHeight}px`;
        setVerticalClip(container);
        void container.offsetHeight;
        container.style.transition = `height ${RELOAD_HEIGHT_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        container.style.height = `${targetSkeletonHeight}px`;

        reloadHeightTimer = window.setTimeout(() => {
          clearContainerTransitionStyles(container);
        }, RELOAD_HEIGHT_DURATION_MS + REVEAL_SAFETY_BUFFER_MS);
      } else {
        clearContainerTransitionStyles(container);
      }

      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(recordSkeletonHeight);
        observer.observe(skeletonEl);
      }

      return () => {
        if (reloadHeightTimer !== null) window.clearTimeout(reloadHeightTimer);
        observer?.disconnect();
      };
    }

    if (phase === 'preparing') {
      const skeletonEl = skeletonRef.current;
      const contentEl = contentRef.current;

      const measuredSkeleton = skeletonEl?.getBoundingClientRect().height ?? 0;
      const fromHeight =
        measuredSkeleton > 0 ? measuredSkeleton : lastSkeletonHeightRef.current;
      const initialToHeight = contentEl?.getBoundingClientRect().height ?? 0;

      if (
        container &&
        fromHeight > 0 &&
        initialToHeight > 0 &&
        Math.abs(fromHeight - initialToHeight) > HEIGHT_DIFF_THRESHOLD_PX
      ) {
        container.style.transition = 'none';
        container.style.height = `${Math.round(fromHeight)}px`;
        setVerticalClip(container);
        // Flush layout so the locked starting height commits before first paint.
        void container.offsetHeight;
        isHeightLockedRef.current = true;
      } else {
        clearContainerTransitionStyles(container);
        isHeightLockedRef.current = false;
      }

      // Wait two animation frames so frame 0 paints with the opaque skeleton
      // intact while heavy children (charts, tables) complete initial layout
      // and mount effects before the GPU crossfade starts.
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setPhase('revealing');
        });
      });

      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (phase === 'revealing') {
      const contentEl = contentRef.current;

      const applyTargetHeight = () => {
        if (!contentEl) return;
        const toHeight = Math.round(contentEl.getBoundingClientRect().height);
        if (toHeight > 0) {
          lastContentHeightRef.current = toHeight;
          if (isHeightLockedRef.current && container) {
            container.style.transition = `height ${REVEAL_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
            container.style.height = `${toHeight}px`;
          }
        }
      };

      applyTargetHeight();

      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && contentEl) {
        observer = new ResizeObserver(applyTargetHeight);
        observer.observe(contentEl);
      }

      const timer = window.setTimeout(() => {
        setPhase('ready');
      }, REVEAL_DURATION_MS + REVEAL_SAFETY_BUFFER_MS);

      return () => {
        window.clearTimeout(timer);
        observer?.disconnect();
      };
    }

    // phase === 'ready'
    clearContainerTransitionStyles(container);
    isHeightLockedRef.current = false;

    const contentEl = contentRef.current;
    if (!contentEl) return;

    const recordContentHeight = () => {
      const height = contentEl.getBoundingClientRect().height;
      if (height > 0) lastContentHeightRef.current = height;
    };
    recordContentHeight();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(recordContentHeight);
    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [phase, isReloading]);

  const skeletonNode = skeleton ?? (
    <div className="w-full min-h-[300px] flex flex-col items-center justify-center gap-3 py-16 flex-1 bg-white/80 rounded-2xl">
      <Loader2 className="w-8 h-8 animate-spin text-systemBlue" strokeWidth={2.5} />
      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
        Loading records...
      </span>
    </div>
  );

  const showSkeleton = phase !== 'ready';
  const showContent = !isLoading;

  const skeletonClassName =
    phase === 'loading'
      ? `transition-skeleton-layer transition-skeleton-layer--active${
          isReloading ? ' transition-skeleton-layer--enter' : ''
        }`
      : phase === 'preparing'
        ? 'transition-skeleton-layer transition-skeleton-layer--preparing'
        : 'transition-skeleton-layer transition-skeleton-layer--revealing';

  const riseModifier = subtleRise ? ' transition-content-layer--rise' : '';

  const contentClassName =
    phase === 'preparing'
      ? `transition-content-layer transition-content-layer--preparing${riseModifier}`
      : phase === 'revealing'
        ? `transition-content-layer transition-content-layer--revealing${riseModifier}`
        : !cameFromSkeleton && animateContent
          ? 'transition-content-layer transition-content-layer--mount'
          : 'transition-content-layer transition-content-layer--ready';

  return (
    <div
      ref={containerRef}
      data-transition-phase={phase}
      className={`transition-wrapper relative w-full ${className}`}
      aria-busy={isLoading ? 'true' : undefined}
      aria-live={isLoading ? 'polite' : undefined}
    >
      {showSkeleton ? (
        <div
          key="skeleton"
          ref={skeletonRef}
          aria-hidden={phase !== 'loading' ? 'true' : undefined}
          onTransitionEnd={(event) => {
            if (
              phase === 'revealing' &&
              !isHeightLockedRef.current &&
              event.target === event.currentTarget &&
              event.propertyName === 'opacity'
            ) {
              setPhase('ready');
            }
          }}
          className={skeletonClassName}
        >
          {skeletonNode}
        </div>
      ) : null}

      {showContent ? (
        <div key="content" ref={contentRef} className={contentClassName}>
          {children}
        </div>
      ) : null}
    </div>
  );
};

export default TransitionWrapper;
