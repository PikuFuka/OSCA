import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useReducedMotion } from '../../motion';

export interface CarouselImage {
  id?: string;
  src: string;
  webpSrc?: string;
  alt: string;
  caption?: string;
  subcaption?: string;
  focalPoint?: string;
  placeholder?: string;
}

export interface ImageCarouselProps {
  images: CarouselImage[];
  /** Auto-advance interval in milliseconds (default 5000ms). */
  interval?: number;
  /** Optional caption overrides aligned by slide index. */
  captions?: string[];
  /** Optional branding or header rendered at the top of the panel. */
  topOverlay?: React.ReactNode;
  /** Whether to display caption/subcaption overlays (default true). */
  showCaptions?: boolean;
  /** Whether to display clickable dot indicators (default true). */
  showDots?: boolean;
  /**
   * Visual overlay tone:
   * - 'dark' (default): deeper blue-to-navy tint overlay for contrast-heavy headers
   * - 'natural': bright, faithful photography with light top scrim and sleek bottom control pill
   * - 'clean': pure editorial photograph with zero gradients, scrims, or overlays on the image
   */
  tone?: 'dark' | 'natural' | 'clean';
  /**
   * Where slideshow controls are rendered:
   * - 'inside' (default): overlaid inside the image frame
   * - 'below': rendered cleanly beneath the framed photograph so zero UI overlaps the image
   */
  controlsPlacement?: 'inside' | 'below';
  /** Optional classes applied to the bounded photograph frame (used with controlsPlacement="below"). */
  frameClassName?: string;
  ariaLabel?: string;
  className?: string;
  /** Compact mode for short mobile banners. */
  compact?: boolean;
  /** Optional tint overlay class applied over the photos (e.g. 'bg-black/10'). */
  photoTintClassName?: string;
}

const KEN_BURNS_VARIANTS = [
  'carousel-kb-tl',
  'carousel-kb-tr',
  'carousel-kb-bl',
  'carousel-kb-center',
] as const;

const KEN_BURNS_SUBTLE_VARIANTS = [
  'carousel-kb-subtle-tl',
  'carousel-kb-subtle-tr',
  'carousel-kb-subtle-bl',
  'carousel-kb-subtle-center',
] as const;

const SWIPE_THRESHOLD_PX = 40;

/**
 * Reusable, accessible crossfade image carousel with Ken Burns motion,
 * hover/focus/tab-visibility pause, touch swipe, keyboard navigation,
 * progressive WebP/JPG loading, and graceful error fallback.
 */
export const ImageCarousel: React.FC<ImageCarouselProps> = ({
  images,
  interval = 5000,
  captions,
  topOverlay,
  showCaptions = true,
  showDots = true,
  tone = 'dark',
  controlsPlacement = 'inside',
  frameClassName = '',
  ariaLabel = 'Image carousel',
  className = '',
  compact = false,
  photoTintClassName,
}) => {
  const reducedMotion = useReducedMotion();
  const [failedIndices, setFailedIndices] = useState<Set<number>>(() => new Set());
  const [loadedIndices, setLoadedIndices] = useState<Set<number>>(() => new Set());
  const [mountedIndices, setMountedIndices] = useState<Set<number>>(() => new Set([0, 1]));
  const [activeIndex, setActiveIndex] = useState<number>(0);

  // Pause triggers
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  );

  // Monotonic key bumped on every manual navigation so intervals never stack or drift
  const [timerResetKey, setTimerResetKey] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const validIndices = useMemo(
    () => images.map((_, idx) => idx).filter((idx) => !failedIndices.has(idx)),
    [images, failedIndices]
  );

  const safeActiveIndex = useMemo(() => {
    if (validIndices.length === 0) return -1;
    if (validIndices.includes(activeIndex)) return activeIndex;
    return validIndices[0];
  }, [activeIndex, validIndices]);

  // Preload first slide via <link rel="preload"> for fast LCP
  useEffect(() => {
    const first = images[0];
    if (!first || typeof document === 'undefined') return;
    const href = first.webpSrc || first.src;
    const existing = document.querySelector(`link[rel="preload"][href="${href}"]`);
    if (existing) return;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = href;
    document.head.appendChild(link);
    return () => {
      if (link.parentNode) link.parentNode.removeChild(link);
    };
  }, [images]);

  // Mount active slide + next slide ahead of time so crossfades never flash empty
  useEffect(() => {
    if (validIndices.length === 0 || safeActiveIndex < 0) return;
    const pos = validIndices.indexOf(safeActiveIndex);
    const nextIdx = validIndices[(pos + 1) % validIndices.length];
    const prevIdx = validIndices[(pos - 1 + validIndices.length) % validIndices.length];
    setMountedIndices((prev) => {
      if (prev.has(safeActiveIndex) && prev.has(nextIdx) && prev.has(prevIdx)) return prev;
      const next = new Set(prev);
      next.add(safeActiveIndex);
      next.add(nextIdx);
      next.add(prevIdx);
      return next;
    });
  }, [safeActiveIndex, validIndices]);

  // Pause autoplay when browser tab is hidden (Page Visibility API)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const stepSlide = useCallback(
    (delta: 1 | -1, manual = false) => {
      if (validIndices.length <= 1) return;
      setActiveIndex((prev) => {
        const currentPos = validIndices.indexOf(prev);
        const startPos = currentPos >= 0 ? currentPos : 0;
        const nextPos = (startPos + delta + validIndices.length) % validIndices.length;
        return validIndices[nextPos];
      });
      if (manual) {
        setTimerResetKey((k) => k + 1);
      }
    },
    [validIndices]
  );

  const goToSlide = useCallback(
    (index: number) => {
      if (failedIndices.has(index) || index < 0 || index >= images.length) return;
      setActiveIndex(index);
      setTimerResetKey((k) => k + 1);
    },
    [failedIndices, images.length]
  );

  const isAutoplayPaused =
    reducedMotion ||
    isHovered ||
    isFocused ||
    isUserPaused ||
    isTabHidden ||
    validIndices.length <= 1;

  // Clean interval management: clears on unmount, pause, or manual nav and restarts cleanly
  useEffect(() => {
    if (isAutoplayPaused || interval <= 0) return;
    const id = window.setInterval(() => {
      stepSlide(1, false);
    }, interval);
    return () => window.clearInterval(id);
  }, [isAutoplayPaused, interval, stepSlide, timerResetKey]);

  const handleImageLoad = useCallback((idx: number) => {
    setLoadedIndices((prev) => {
      if (prev.has(idx)) return prev;
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
  }, []);

  const handleImageError = useCallback(
    (idx: number) => {
      setFailedIndices((prev) => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
      setActiveIndex((current) => {
        if (current !== idx) return current;
        const remaining = images.map((_, i) => i).filter((i) => i !== idx && !failedIndices.has(i));
        return remaining.length > 0 ? remaining[0] : -1;
      });
    },
    [images, failedIndices]
  );

  const handleFocus = useCallback(() => setIsFocused(true), []);
  const handleBlur = useCallback((event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsFocused(false);
    }
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepSlide(1, true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepSlide(-1, true);
      }
    },
    [stepSlide]
  );

  const handleTouchStart = useCallback((event: React.TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  }, []);

  const handleTouchEnd = useCallback(
    (event: React.TouchEvent<HTMLElement>) => {
      if (touchStartXRef.current === null || touchStartYRef.current === null) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - touchStartXRef.current;
      const dy = touch.clientY - touchStartYRef.current;
      touchStartXRef.current = null;
      touchStartYRef.current = null;

      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy)) {
        stepSlide(dx < 0 ? 1 : -1, true);
      }
    },
    [stepSlide]
  );

  const activeSlide = safeActiveIndex >= 0 ? images[safeActiveIndex] : null;
  const activeCaption =
    safeActiveIndex >= 0
      ? captions?.[safeActiveIndex] ?? activeSlide?.caption ?? ''
      : 'Office for Senior Citizens\u2019 Affairs';
  const activeSubcaption = activeSlide?.subcaption;
  const activeValidPos = safeActiveIndex >= 0 ? validIndices.indexOf(safeActiveIndex) : 0;
  const isNatural = tone === 'natural';
  const isClean = tone === 'clean';
  const isBelowControls = controlsPlacement === 'below';

  const slidesLayer = (
    <div className="absolute inset-0">
      {validIndices.length === 0 ? (
        /* Branded solid/gradient fallback if all images fail to load */
        <div
          data-testid="carousel-fallback"
          className="absolute inset-0 bg-gradient-to-br from-[#1e3a8a] via-[#007aff]/80 to-[#0b1936]"
        />
      ) : (
        images.map((slide, idx) => {
          if (failedIndices.has(idx)) return null;
          const isActive = idx === safeActiveIndex;
          const shouldMountImage = mountedIndices.has(idx);
          const isLoaded = loadedIndices.has(idx);
          const kbList = isClean ? KEN_BURNS_SUBTLE_VARIANTS : KEN_BURNS_VARIANTS;
          const kbClass = !reducedMotion && isActive ? kbList[idx % kbList.length] : '';
          const focalPoint = slide.focalPoint || '50% 35%';
          const photoClass = isClean
            ? 'carousel-photo-clean'
            : isNatural
            ? 'carousel-photo-natural'
            : 'carousel-photo';

          return (
            <div
              key={slide.id || slide.src}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${images.length}`}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isActive
                  ? 'opacity-100 scale-100 z-[1]'
                  : reducedMotion
                  ? 'opacity-0 z-0 pointer-events-none'
                  : 'opacity-0 scale-[1.018] z-0 pointer-events-none'
              }`}
            >
              {/* Low-res blurred preview underneath to eliminate visual pop & layout shift */}
              {slide.placeholder && !isLoaded && (
                <img
                  src={slide.placeholder}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover scale-105 blur-md"
                  style={{ objectPosition: focalPoint }}
                />
              )}

              {shouldMountImage && (
                <picture className="block w-full h-full">
                  {slide.webpSrc && <source srcSet={slide.webpSrc} type="image/webp" />}
                  <img
                    ref={(el) => {
                      if (el && el.complete && el.naturalWidth > 0) {
                        handleImageLoad(idx);
                      }
                    }}
                    src={slide.src}
                    alt={slide.alt}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'auto'}
                    onLoad={() => handleImageLoad(idx)}
                    onError={() => handleImageError(idx)}
                    className={`${photoClass} w-full h-full object-cover transition-opacity duration-500 ${
                      isLoaded ? 'opacity-100' : 'opacity-0'
                    } ${kbClass}`}
                    style={{
                      objectPosition: focalPoint,
                      animationDuration: `${interval + 1200}ms`,
                      animationPlayState: isAutoplayPaused ? 'paused' : 'running',
                    }}
                  />
                </picture>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  if (isBelowControls) {
    return (
      <section
        role="region"
        aria-roledescription="carousel"
        aria-label={ariaLabel}
        tabIndex={0}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`group/carousel relative select-none focus-visible:outline-none ${className}`}
      >
        {/* Pure framed editorial photograph container — zero overlays, zero masks, zero scrims */}
        <div
          className={`relative w-full overflow-hidden bg-slate-200 ${
            frameClassName || 'aspect-[16/10] rounded-[24px]'
          }`}
        >
          {slidesLayer}
        </div>

        {/* Quiet below-frame slideshow controls outside the photo */}
        {validIndices.length > 1 && (
          <div className="mt-3.5 flex items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="text-[13.5px] font-medium text-slate-600 tabular-nums shrink-0">
                {activeValidPos + 1} / {validIndices.length}
              </span>
              {!reducedMotion && interval > 0 && (
                <div
                  aria-hidden="true"
                  className="hidden sm:block h-[2px] w-28 lg:w-36 rounded-full bg-slate-200/90 overflow-hidden"
                >
                  <div
                    key={`${safeActiveIndex}-${timerResetKey}`}
                    className="h-full w-full rounded-full bg-systemBlue/75 origin-left carousel-progress-bar"
                    style={{
                      animationDuration: `${interval}ms`,
                      animationPlayState: isAutoplayPaused ? 'paused' : 'running',
                    }}
                  />
                </div>
              )}
            </div>

            {showDots && (
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose slide">
                {validIndices.map((slideIdx, pos) => {
                  const isCurrent = slideIdx === safeActiveIndex;
                  return (
                    <button
                      key={images[slideIdx].id || slideIdx}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Go to slide ${pos + 1} of ${validIndices.length}`}
                      onClick={() => goToSlide(slideIdx)}
                      className={`h-1.5 rounded-full transition-[width,background-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue ${
                        isCurrent ? 'w-5 bg-systemBlue' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            <div className="inline-flex items-center gap-1 opacity-75 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
              <button
                type="button"
                onClick={() => stepSlide(-1, true)}
                aria-label="Previous slide"
                className="h-8 w-8 rounded-full text-slate-600 hover:bg-slate-200/75 hover:text-slate-950 grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => stepSlide(1, true)}
                aria-label="Next slide"
                className="h-8 w-8 rounded-full text-slate-600 hover:bg-slate-200/75 hover:text-slate-950 grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue"
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => setIsUserPaused((p) => !p)}
                aria-pressed={isUserPaused}
                aria-label={isUserPaused ? 'Resume slideshow' : 'Pause slideshow'}
                className="h-8 w-8 rounded-full text-slate-600 hover:bg-slate-200/75 hover:text-slate-950 grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue"
              >
                {isUserPaused || reducedMotion ? (
                  <Play size={13} className="translate-x-[0.5px]" />
                ) : (
                  <Pause size={13} />
                )}
              </button>
            </div>
          </div>
        )}

        <style>{`
          .carousel-photo-clean {
            will-change: transform;
          }
          .carousel-progress-bar {
            animation-name: carouselProgressFill;
            animation-timing-function: linear;
            animation-fill-mode: forwards;
          }
          .carousel-kb-subtle-tl {
            animation-name: carouselKbSubtleTl;
            animation-timing-function: cubic-bezier(0.25, 0.1, 0.25, 1);
            animation-fill-mode: forwards;
          }
          .carousel-kb-subtle-tr {
            animation-name: carouselKbSubtleTr;
            animation-timing-function: cubic-bezier(0.25, 0.1, 0.25, 1);
            animation-fill-mode: forwards;
          }
          .carousel-kb-subtle-bl {
            animation-name: carouselKbSubtleBl;
            animation-timing-function: cubic-bezier(0.25, 0.1, 0.25, 1);
            animation-fill-mode: forwards;
          }
          .carousel-kb-subtle-center {
            animation-name: carouselKbSubtleCenter;
            animation-timing-function: cubic-bezier(0.25, 0.1, 0.25, 1);
            animation-fill-mode: forwards;
          }
          @keyframes carouselProgressFill {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
          }
          @keyframes carouselKbSubtleTl {
            from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
            to { transform: scale3d(1.055, 1.055, 1) translate3d(-0.8%, -0.5%, 0); }
          }
          @keyframes carouselKbSubtleTr {
            from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
            to { transform: scale3d(1.055, 1.055, 1) translate3d(0.8%, -0.5%, 0); }
          }
          @keyframes carouselKbSubtleBl {
            from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
            to { transform: scale3d(1.055, 1.055, 1) translate3d(-0.6%, 0.5%, 0); }
          }
          @keyframes carouselKbSubtleCenter {
            from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
            to { transform: scale3d(1.055, 1.055, 1) translate3d(0, -0.4%, 0); }
          }
          @media (prefers-reduced-motion: reduce) {
            .carousel-kb-subtle-tl,
            .carousel-kb-subtle-tr,
            .carousel-kb-subtle-bl,
            .carousel-kb-subtle-center,
            .carousel-progress-bar {
              animation: none !important;
            }
            .carousel-photo-clean {
              transform: none !important;
            }
          }
        `}</style>
      </section>
    );
  }

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`group/carousel relative w-full h-full overflow-hidden ${
        isNatural || isClean
          ? 'bg-slate-200'
          : 'bg-gradient-to-br from-[#1e3a8a] via-[#13295c] to-[#0b1936]'
      } select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-systemBlue focus-visible:ring-offset-2 ${className}`}
    >
      {/* Slides Layer (crossfade via GPU opacity + Ken Burns GPU transform) */}
      {slidesLayer}

      {/* Optional uniform photo tint */}
      {photoTintClassName && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[2] ${photoTintClassName}`}
        />
      )}

      {/* Subtle brand wash (none in clean mode; light in natural mode; deeper navy in dark mode) */}
      {isClean ? null : isNatural ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-20 z-[2] bg-gradient-to-b from-white/25 via-white/5 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 z-[2] bg-gradient-to-t from-slate-950/35 via-slate-950/10 to-transparent"
          />
        </>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-br from-[#007aff]/25 via-[#1e3a8a]/35 to-[#0b1936]/50"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 z-[2] bg-gradient-to-b from-[#0b1936]/70 via-[#0b1936]/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-[#0b1936]/75 via-[#0b1936]/25 to-transparent ${
              showCaptions ? 'h-56' : 'h-28'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[4] rounded-[inherit] ring-1 ring-inset ring-white/20"
          />
        </>
      )}

      {/* Foreground Content Layer (force-light keeps white photo overlays crisp in dark mode) */}
      <div
        className={`force-light relative z-[3] flex h-full flex-col justify-between ${
          compact ? 'p-4' : 'p-5 lg:p-7'
        }`}
      >
        {/* Top Row: Brand Overlay (+ Pause/Play on dark mode; in natural mode pause sits cleanly with bottom controls) */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">{topOverlay}</div>

          {!compact && !isNatural && !isClean && validIndices.length > 1 && (
            <button
              type="button"
              onClick={() => setIsUserPaused((p) => !p)}
              aria-pressed={isUserPaused}
              aria-label={isUserPaused ? 'Resume slideshow' : 'Pause slideshow'}
              className="h-8 w-8 shrink-0 rounded-full border border-white/20 bg-[#0b1936]/45 text-white/90 hover:bg-[#0b1936]/70 hover:text-white backdrop-blur-md grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isUserPaused || reducedMotion ? <Play size={13} className="translate-x-[0.5px]" /> : <Pause size={13} />}
            </button>
          )}
        </div>

        {/* Bottom Controls (and optional Caption) */}
        {compact ? (
          <div className="flex items-end justify-between gap-3">
            {showCaptions && activeCaption ? (
              <p className="text-[14px] font-semibold text-white leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)] truncate">
                {activeCaption}
              </p>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/35 hover:bg-slate-950/55 px-2.5 py-1 text-[12px] font-medium text-white/85 backdrop-blur-sm tabular-nums opacity-70 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                <span>
                  {activeValidPos + 1} / {validIndices.length}
                </span>
                {validIndices.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepSlide(-1, true)}
                      aria-label="Previous slide"
                      className="h-5 w-5 inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full transition-colors"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSlide(1, true)}
                      aria-label="Next slide"
                      className="h-5 w-5 inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full transition-colors"
                    >
                      <ChevronRight size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsUserPaused((p) => !p)}
                      aria-pressed={isUserPaused}
                      aria-label={isUserPaused ? 'Resume slideshow' : 'Pause slideshow'}
                      className="h-5 w-5 inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-full transition-colors"
                    >
                      {isUserPaused || reducedMotion ? <Play size={11} /> : <Pause size={11} />}
                    </button>
                  </>
                )}
              </div>
            )}
            {showDots && validIndices.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Choose slide">
                {validIndices.map((slideIdx, pos) => {
                  const isCurrent = slideIdx === safeActiveIndex;
                  return (
                    <button
                      key={images[slideIdx].id || slideIdx}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Go to slide ${pos + 1} of ${validIndices.length}`}
                      onClick={() => goToSlide(slideIdx)}
                      className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${
                        isCurrent ? 'w-5 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Optional glassmorphism caption card */}
            {showCaptions && activeCaption && (
              <div className="rounded-2xl border border-white/15 bg-[#0b1936]/45 px-4 py-3.5 backdrop-blur-md">
                <p
                  key={safeActiveIndex}
                  className="carousel-caption-in text-[16px] font-semibold text-white leading-snug tracking-[-0.01em]"
                >
                  {activeCaption}
                </p>
                {activeSubcaption && (
                  <p className="mt-1 text-[13px] font-normal text-white/80 leading-relaxed">
                    {activeSubcaption}
                  </p>
                )}
              </div>
            )}

            {/* Bottom Controls: optional Dots + Counter + Prev/Next + Pause/Play */}
            {validIndices.length > 1 && (
              <div
                className={
                  isNatural || isClean
                    ? 'inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/40 hover:bg-slate-950/60 px-2.5 py-1 backdrop-blur-md opacity-65 hover:opacity-100 focus-within:opacity-100 transition-[opacity,background-color] duration-200'
                    : 'flex items-center justify-between gap-3'
                }
              >
                {showDots && (
                  <>
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose slide">
                      {validIndices.map((slideIdx, pos) => {
                        const isCurrent = slideIdx === safeActiveIndex;
                        return (
                          <button
                            key={images[slideIdx].id || slideIdx}
                            type="button"
                            role="tab"
                            aria-selected={isCurrent}
                            aria-label={`Go to slide ${pos + 1} of ${validIndices.length}`}
                            onClick={() => goToSlide(slideIdx)}
                            className={`h-2 rounded-full transition-[width,background-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                              isCurrent ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/80'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {(isNatural || isClean) && <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />}
                  </>
                )}

                <div className="flex items-center gap-0.5 shrink-0">
                  <span className="px-1.5 text-[12px] font-medium text-white/90 tabular-nums">
                    {activeValidPos + 1} / {validIndices.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepSlide(-1, true)}
                    aria-label="Previous slide"
                    className={
                      isNatural || isClean
                        ? 'h-6 w-6 rounded-full text-white/85 hover:bg-white/15 hover:text-white grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
                        : 'h-7 w-7 rounded-full border border-white/20 bg-white/10 text-white/95 hover:bg-white/25 hover:text-white grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
                    }
                  >
                    <ChevronLeft size={isNatural || isClean ? 14 : 15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepSlide(1, true)}
                    aria-label="Next slide"
                    className={
                      isNatural || isClean
                        ? 'h-6 w-6 rounded-full text-white/85 hover:bg-white/15 hover:text-white grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
                        : 'h-7 w-7 rounded-full border border-white/20 bg-white/10 text-white/95 hover:bg-white/25 hover:text-white grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
                    }
                  >
                    <ChevronRight size={isNatural || isClean ? 14 : 15} />
                  </button>
                  {(isNatural || isClean) && (
                    <button
                      type="button"
                      onClick={() => setIsUserPaused((p) => !p)}
                      aria-pressed={isUserPaused}
                      aria-label={isUserPaused ? 'Resume slideshow' : 'Pause slideshow'}
                      className="h-6 w-6 rounded-full text-white/85 hover:bg-white/15 hover:text-white grid place-items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {isUserPaused || reducedMotion ? (
                        <Play size={11} className="translate-x-[0.5px]" />
                      ) : (
                        <Pause size={11} />
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        .carousel-photo {
          filter: brightness(0.88) contrast(1.06) saturate(1.08);
          will-change: transform;
          backface-visibility: hidden;
        }
        .carousel-photo-natural {
          filter: brightness(0.96) contrast(1.03) saturate(1.04);
          will-change: transform;
          backface-visibility: hidden;
        }
        .carousel-photo-clean {
          filter: contrast(1.06) saturate(1.06);
          image-rendering: high-quality;
          will-change: transform;
          backface-visibility: hidden;
        }
        :root[data-theme='dark'] .carousel-photo-clean {
          filter: brightness(0.9) contrast(1.05) saturate(1.04);
        }
        .carousel-kb-tl {
          animation-name: carouselKbTl;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-tr {
          animation-name: carouselKbTr;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-bl {
          animation-name: carouselKbBl;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-center {
          animation-name: carouselKbCenter;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-subtle-tl {
          animation-name: carouselKbSubtleTl;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-subtle-tr {
          animation-name: carouselKbSubtleTr;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-subtle-bl {
          animation-name: carouselKbSubtleBl;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-kb-subtle-center {
          animation-name: carouselKbSubtleCenter;
          animation-timing-function: ease-out;
          animation-fill-mode: forwards;
        }
        .carousel-caption-in {
          animation: carouselCaptionFade 420ms var(--ease-out, ease-out) both;
        }

        @keyframes carouselKbTl {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.08, 1.08, 1) translate3d(-1.2%, -0.8%, 0); }
        }
        @keyframes carouselKbTr {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.08, 1.08, 1) translate3d(1.2%, -0.8%, 0); }
        }
        @keyframes carouselKbBl {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.08, 1.08, 1) translate3d(-1%, 0.8%, 0); }
        }
        @keyframes carouselKbCenter {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.08, 1.08, 1) translate3d(0, -0.6%, 0); }
        }
        @keyframes carouselKbSubtleTl {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.03, 1.03, 1) translate3d(-0.6%, -0.4%, 0); }
        }
        @keyframes carouselKbSubtleTr {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.03, 1.03, 1) translate3d(0.6%, -0.4%, 0); }
        }
        @keyframes carouselKbSubtleBl {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.03, 1.03, 1) translate3d(-0.5%, 0.4%, 0); }
        }
        @keyframes carouselKbSubtleCenter {
          from { transform: scale3d(1, 1, 1) translate3d(0, 0, 0); }
          to { transform: scale3d(1.03, 1.03, 1) translate3d(0, -0.3%, 0); }
        }
        @keyframes carouselCaptionFade {
          from { opacity: 0; transform: translate3d(0, 4px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }

        @media (prefers-reduced-motion: reduce) {
          .carousel-kb-tl,
          .carousel-kb-tr,
          .carousel-kb-bl,
          .carousel-kb-center,
          .carousel-kb-subtle-tl,
          .carousel-kb-subtle-tr,
          .carousel-kb-subtle-bl,
          .carousel-kb-subtle-center,
          .carousel-caption-in {
            animation: none !important;
          }
          .carousel-photo,
          .carousel-photo-natural,
          .carousel-photo-clean {
            transform: none !important;
          }
        }
      `}</style>
    </section>
  );
};

export default ImageCarousel;
