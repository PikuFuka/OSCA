import React, { useLayoutEffect, useRef, useState } from 'react';
import { DURATION, prefersReducedMotion } from '../motion/tokens';
import { SkeletonRect, SkeletonText } from './Skeleton';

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

const REVEAL_DELAY_MS = 40;
const REVEAL_SAFETY_BUFFER_MS = 50;

/**
 * Smooth, zero-snap crossfade wrapper between skeleton loading and content.
 *
 * Strictly animates `opacity` and `transform` only (never `height` or layout
 * properties) to hold 60fps on low-end hardware:
 * 1. Single persistent DOM tree — the skeleton node stays mounted across
 *    `loading -> preparing -> revealing` so shimmer waves never reset; the
 *    shimmer softly extinguishes while the skeleton dissolves over incoming
 *    content.
 * 2. Two-frame GPU-primed handoff — real content mounts silently behind the
 *    opaque skeleton on frame 0 (completing React/SVG/Recharts layout with
 *    child CSS animations paused), then crossfades in sync from frame 1.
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
    if (phase === 'preparing') {
      // Commit initial opacity: 0 / transform before scheduling the reveal so
      // the browser never coalesces preparing -> revealing and skips the fade.
      contentRef.current?.getBoundingClientRect();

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
      const timer = window.setTimeout(() => {
        setPhase('ready');
      }, DURATION.page + REVEAL_DELAY_MS + REVEAL_SAFETY_BUFFER_MS);

      return () => {
        window.clearTimeout(timer);
      };
    }

    return undefined;
  }, [phase]);

  const skeletonNode = skeleton ?? (
    <div className="w-full min-h-[240px] p-6 space-y-4 bg-white rounded-2xl border border-slate-200/70">
      <div className="flex items-center justify-between gap-4">
        <SkeletonText className="h-5 w-40" />
        <SkeletonRect className="h-9 w-28 rounded-xl" />
      </div>
      <div className="space-y-3 pt-2">
        <SkeletonRect className="h-12 w-full rounded-xl" />
        <SkeletonRect className="h-12 w-full rounded-xl" />
        <SkeletonRect className="h-12 w-5/6 rounded-xl" />
      </div>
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
          className={skeletonClassName}
        >
          {skeletonNode}
        </div>
      ) : null}

      {showContent ? (
        <div
          key="content"
          ref={contentRef}
          onTransitionEnd={(event) => {
            if (
              phase === 'revealing' &&
              event.target === event.currentTarget &&
              event.propertyName === 'opacity'
            ) {
              setPhase('ready');
            }
          }}
          className={contentClassName}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
};

export default TransitionWrapper;
