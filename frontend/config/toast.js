/**
 * Centralized toast motion & behavior configuration.
 *
 * All toast animation timings and feature flags live here.
 * Setting `ANIMATE = false` restores fully instant toasts while keeping
 * auto-dismiss and hover/focus timing behavior identical.
 */
export const TOAST_CONFIG = {
  ANIMATE: true,
  ENTER_MS: 200,
  EXIT_MS: 150,
  MOVE_MS: 180,
  PROGRESS: true,
  EXIT_FALLBACK_MS: 250,
  DEFAULT_DURATION_MS: 3200,
  VALIDATION_MIN_DURATION_MS: 8000,
};

export const ANIMATE = TOAST_CONFIG.ANIMATE;
export const ENTER_MS = TOAST_CONFIG.ENTER_MS;
export const EXIT_MS = TOAST_CONFIG.EXIT_MS;
export const MOVE_MS = TOAST_CONFIG.MOVE_MS;
export const PROGRESS = TOAST_CONFIG.PROGRESS;
export const VALIDATION_MIN_DURATION_MS = TOAST_CONFIG.VALIDATION_MIN_DURATION_MS;

export default TOAST_CONFIG;
