/**
 * OSCA Motion System: JS-side tokens.
 *
 * These numbers MUST mirror the CSS custom properties declared in
 * `motion/motion.css` (`--motion-*`). `motion/tokens.test.ts` fails the build
 * if the two drift apart, so CSS and JS animations always share one timing.
 */

export const DURATION = {
  /** Micro feedback: press, tiny toggles. */
  instant: 80,
  /** Hover / focus / press feedback. */
  fast: 120,
  /** Default enter/exit for popovers, dialogs, toasts. */
  base: 220,
  /** Larger surfaces: dialog panels, skeleton → content crossfades. */
  slow: 360,
  /** Route-level transitions only. */
  page: 420,
  /** One-time emphasis moments (chart entrance, ID card flip). */
  emphasis: 480,
} as const;

export type DurationToken = keyof typeof DURATION;

export const EASING = {
  /** Entrances: fast start, silky soft landing. */
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Exits: gentle start, quick finish. */
  in: 'cubic-bezier(0.4, 0, 1, 1)',
  /** Symmetric moves between two resting states. */
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  /** Interactive elements: a whisper of overshoot. */
  spring: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
  /** Smooth opacity crossfades and view transitions. */
  standard: 'cubic-bezier(0.25, 0.8, 0.25, 1)',
} as const;

export type EasingToken = keyof typeof EASING;

/** Delay between staggered children, and the cap after which they share a delay. */
export const STAGGER_STEP_MS = 30;
export const STAGGER_MAX_ITEMS = 6;

export const staggerDelay = (index: number): number =>
  Math.min(Math.max(index, 0), STAGGER_MAX_ITEMS) * STAGGER_STEP_MS;

/** True when the user has asked the OS for reduced motion. */
export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * True only in a real browser that supports media queries AND the user has not
 * requested reduced motion. Non-browser environments (SSR, jsdom tests) never
 * animate, so exit transitions resolve synchronously there.
 */
export const shouldAnimate = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Resolve a duration token to ms, collapsing to 0 when motion is disabled. */
export const motionMs = (token: DurationToken): number =>
  shouldAnimate() ? DURATION[token] : 0;
