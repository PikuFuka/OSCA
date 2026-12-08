import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { TOAST_CONFIG } from '../config/toast';
import '../toast.css';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ValidationFieldError {
  /** DOM id of the input/control to scroll to and focus when clicked. */
  fieldId: string;
  /** Human-readable field label (e.g. "Last Name"). */
  label: string;
  /** Optional inline validation message for context. */
  message?: string;
  /** Optional hook invoked before focusing the field (e.g. switch step/tab). */
  onFocusField?: () => void;
}

export interface ToastEntry {
  id: number;
  message: string;
  type: ToastType;
  /** Persistent toasts stay visible until dismissed and hide the progress bar. */
  persistent?: boolean;
  /** Optional custom auto-dismiss duration in ms. */
  duration?: number;
  /** Grouped validation field errors rendered as clickable focus links. */
  validationErrors?: ValidationFieldError[];
}

interface ToastProps {
  message: string;
  type: ToastType;
  isVisible: boolean;
  onClose: () => void;
  /** Optional stacked toast items (up to 3 shown cleanly). */
  items?: ToastEntry[];
  onDismissItem?: (id: number) => void;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const toastVisuals: Record<
  ToastType,
  {
    label: string;
    accent: string;
    iconClass: string;
    progressBarBg: string;
    itemBulletBg: string;
  }
> = {
  success: {
    label: 'Success',
    accent: 'bg-emerald-500',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    progressBarBg: 'bg-emerald-500',
    itemBulletBg: 'bg-emerald-500',
  },
  error: {
    label: 'Action Required',
    accent: 'bg-rose-500',
    iconClass: 'text-rose-600 dark:text-rose-400',
    progressBarBg: 'bg-rose-500',
    itemBulletBg: 'bg-rose-500',
  },
  warning: {
    label: 'Attention',
    accent: 'bg-amber-500',
    iconClass: 'text-amber-600 dark:text-amber-400',
    progressBarBg: 'bg-amber-500',
    itemBulletBg: 'bg-amber-500',
  },
  info: {
    label: 'Notice',
    accent: 'bg-systemBlue',
    iconClass: 'text-primary',
    progressBarBg: 'bg-systemBlue',
    itemBulletBg: 'bg-systemBlue',
  },
  loading: {
    label: 'Working',
    accent: 'bg-systemBlue',
    iconClass: 'text-primary',
    progressBarBg: 'bg-systemBlue',
    itemBulletBg: 'bg-systemBlue',
  },
};

const MAX_VISIBLE_VALIDATION_ITEMS = 3;

const cleanValidationLabel = (raw: string): string => {
  const trimmed = raw.trim().replace(/[.!?]+$/, '');
  if (/^please\s+confirm\s+your\s+password$/i.test(trimmed)) {
    return 'Confirm Password';
  }
  const stripped = trimmed
    .replace(/\s+(?:is|are)\s+required$/i, '')
    .replace(/^please\s+(?:enter|provide|select|fill\s+in)\s+(?:your\s+)?/i, '')
    .trim();
  return stripped || trimmed;
};

const focusValidationField = (item: ValidationFieldError) => {
  item.onFocusField?.();
  if (!item.fieldId || typeof document === 'undefined') return;
  const target = document.getElementById(item.fieldId);
  if (!target) return;
  if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
  }
  if (typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
};

const parseToastBody = (message: string) => {
  if (!message) return { isList: false, header: '', items: [] as string[] };

  if (message.includes('•') || message.includes('Please fix the following:')) {
    const parts = message.split(/Please fix the following:\s*/i);
    const prefix = parts.length > 1 ? 'Please fix the following:' : '';
    const contentToSplit = parts.length > 1 ? parts[1] : message;

    const rawItems = contentToSplit
      .split(/[•\n]/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== '...');

    if (rawItems.length > 0) {
      return {
        isList: true,
        header: prefix || 'Required Items',
        items: rawItems,
      };
    }
  }

  return { isList: false, header: '', items: [] as string[] };
};

const ToastIcon: React.FC<{ type: ToastType; iconClass: string }> = ({ type, iconClass }) => {
  if (type === 'loading') {
    return (
      <span className="w-5 h-5 flex items-center justify-center shrink-0" data-toast-icon="loading">
        <svg
          className={`toast-icon-spinner w-[18px] h-[18px] ${iconClass}`}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeOpacity="0.22"
          />
          <path
            d="M21 12a9 9 0 0 0-9-9"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  if (type === 'success') {
    return (
      <span className="w-5 h-5 flex items-center justify-center shrink-0" data-toast-icon="success">
        <CheckCircle2
          key="toast-success-icon"
          className={`toast-icon-success ${iconClass}`}
          size={18}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      </span>
    );
  }

  const Icon = type === 'error' ? AlertCircle : type === 'warning' ? AlertTriangle : Info;
  return (
    <span className="w-5 h-5 flex items-center justify-center shrink-0" data-toast-icon={type}>
      <Icon className={iconClass} size={18} strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
};

interface ToastCardProps {
  entry: ToastEntry;
  exiting: boolean;
  animateEnabled: boolean;
  progressEnabled: boolean;
  onDismiss: (id: number) => void;
  onExitComplete: (id: number) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({
  entry,
  exiting,
  animateEnabled,
  progressEnabled,
  onDismiss,
  onExitComplete,
}) => {
  const [isEntering, setIsEntering] = useState<boolean>(animateEnabled);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const onDismissRef = useRef(onDismiss);
  const onExitCompleteRef = useRef(onExitComplete);
  const timerRef = useRef<number | null>(null);
  const isHoveredRef = useRef(false);
  const isFocusedRef = useRef(false);

  const { isList, items } = useMemo(() => parseToastBody(entry.message), [entry.message]);

  const validationItems = useMemo<ValidationFieldError[] | null>(() => {
    if (entry.validationErrors && entry.validationErrors.length > 0) {
      return entry.validationErrors.map((item) => ({
        ...item,
        label: cleanValidationLabel(item.label),
      }));
    }
    if (isList && items.length > 0) {
      return items.map((raw) => ({
        fieldId: '',
        label: cleanValidationLabel(raw),
        message: raw,
      }));
    }
    return null;
  }, [entry.validationErrors, isList, items]);

  const isValidation = Boolean(validationItems && validationItems.length > 0);
  const isPersistent = Boolean(entry.persistent) || entry.type === 'loading';
  const baseDurationMs =
    entry.duration ??
    (isValidation ? TOAST_CONFIG.VALIDATION_MIN_DURATION_MS : TOAST_CONFIG.DEFAULT_DURATION_MS);
  const durationMs = isValidation
    ? Math.max(baseDurationMs, TOAST_CONFIG.VALIDATION_MIN_DURATION_MS)
    : baseDurationMs;
  const remainingRef = useRef<number>(durationMs);
  const startedAtRef = useRef<number>(0);

  onDismissRef.current = onDismiss;
  onExitCompleteRef.current = onExitComplete;

  // Clear enter animation class (and its will-change) on animationend (with fallback timer),
  // and complete DOM removal on exit animationend/transitionend.
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const onEnd = (event: Event) => {
      if (event.target !== el) return;
      if (exiting) {
        onExitCompleteRef.current(entry.id);
      } else if (isEntering) {
        setIsEntering(false);
      }
    };

    el.addEventListener('animationend', onEnd);
    el.addEventListener('transitionend', onEnd);

    let fallbackTimer: number | null = null;
    if (isEntering && !exiting) {
      const fallbackMs = (prefersReducedMotion() ? 100 : TOAST_CONFIG.ENTER_MS) + 60;
      fallbackTimer = window.setTimeout(() => setIsEntering(false), fallbackMs);
    }

    return () => {
      el.removeEventListener('animationend', onEnd);
      el.removeEventListener('transitionend', onEnd);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    };
  }, [entry.id, isEntering, exiting]);

  // Auto-dismiss timer — identical timing regardless of ANIMATE or reduced motion.
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (exiting || isPersistent) {
      return;
    }

    remainingRef.current = durationMs;

    if (isHoveredRef.current || isFocusedRef.current) {
      setIsPaused(true);
      return;
    }

    startedAtRef.current = Date.now();
    setIsPaused(false);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onDismissRef.current(entry.id);
    }, durationMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [entry.id, entry.type, isPersistent, durationMs, exiting]);

  const pauseCountdown = () => {
    if (isPersistent || exiting) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    }
    setIsPaused(true);
  };

  const resumeCountdown = () => {
    if (isPersistent || exiting) return;
    if (isHoveredRef.current || isFocusedRef.current) return;
    if (remainingRef.current <= 0) {
      onDismissRef.current(entry.id);
      return;
    }
    startedAtRef.current = Date.now();
    setIsPaused(false);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onDismissRef.current(entry.id);
    }, remainingRef.current);
  };

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    pauseCountdown();
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    resumeCountdown();
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
    pauseCountdown();
  };

  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    isFocusedRef.current = false;
    resumeCountdown();
  };

  const visuals = toastVisuals[entry.type];
  const showProgress = progressEnabled && !isPersistent;
  const motionPhaseClass = exiting
    ? 'toast-card--exiting'
    : isEntering
      ? 'toast-card--entering'
      : '';
  const validationTotal = validationItems?.length ?? 0;
  const visibleValidationItems = validationItems
    ? validationItems.slice(0, MAX_VISIBLE_VALIDATION_ITEMS)
    : [];
  const remainingValidationCount = Math.max(0, validationTotal - MAX_VISIBLE_VALIDATION_ITEMS);
  const validationTitle =
    validationTotal === 1
      ? '1 required field is missing'
      : `${validationTotal} required fields are missing`;

  return (
    <div
      ref={cardRef}
      role={exiting ? undefined : isValidation || entry.type === 'error' ? 'alert' : 'status'}
      aria-hidden={exiting || undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      data-toast-card=""
      data-toast-id={entry.id}
      data-toast-type={entry.type}
      data-toast-variant={isValidation ? 'validation' : 'standard'}
      data-state={exiting ? 'closed' : 'open'}
      style={{ maxWidth: isValidation ? '432px' : '396px' }}
      className={`toast-card ${motionPhaseClass} pointer-events-auto relative w-full overflow-hidden bg-surface border border-line shadow-[0_10px_28px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_32px_-10px_rgba(0,0,0,0.65)] rounded-xl`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${visuals.accent}`} aria-hidden="true" />
      <div className="px-4 py-3.5 pl-5">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0 pt-0.5">
            <ToastIcon type={entry.type} iconClass={visuals.iconClass} />
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-fg leading-snug">
                {isValidation ? validationTitle : visuals.label}
              </p>
              {isValidation && (
                <p className="text-[14px] font-normal text-muted leading-snug mt-0.5">
                  Please complete these fields to continue:
                </p>
              )}
            </div>
          </div>

          {/* Dismiss Button (44x44px minimum touch target) */}
          <button
            type="button"
            onClick={() => onDismiss(entry.id)}
            style={{ minWidth: '44px', minHeight: '44px' }}
            className="shrink-0 w-11 h-11 min-w-[44px] min-h-[44px] -mr-2.5 -mt-2 rounded-lg text-muted hover:text-fg hover:bg-slate-100 dark:hover:bg-surface-elevated flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Dismiss notification"
          >
            <X size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Body Content */}
        {isValidation ? (
          <div className="mt-2 pl-7">
            <ul className="space-y-1">
              {visibleValidationItems.map((item, idx) => (
                <li key={`${item.fieldId || item.label}-${idx}`} className="flex items-center gap-2 text-[14px] leading-snug">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${visuals.itemBulletBg} shrink-0`}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => focusValidationField(item)}
                    className="text-[14px] font-semibold text-primary dark:text-blue-300 underline decoration-primary/40 dark:decoration-blue-300/45 hover:decoration-primary dark:hover:decoration-blue-300 underline-offset-2 text-left py-0.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
            {remainingValidationCount > 0 && (
              <p className="mt-1.5 text-[14px] font-medium text-muted leading-snug">
                and {remainingValidationCount} more
              </p>
            )}
          </div>
        ) : (
          <p className="text-[14px] font-medium leading-relaxed text-muted mt-1 pl-7 break-words">
            {entry.message}
          </p>
        )}
      </div>

      {/* Thin 3px bottom progress bar (scaleX linear, paused on hover/focus, hidden for persistent & loading) */}
      {showProgress && (
        <div className="toast-progress-track bg-slate-100 dark:bg-surface-elevated" data-toast-progress="">
          <div
            key={`${entry.id}-${entry.type}-${durationMs}`}
            className={`toast-progress-bar ${visuals.progressBarBg}`}
            data-paused={isPaused ? 'true' : 'false'}
            style={{
              animationDuration: `${durationMs}ms`,
              animationPlayState: isPaused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
};

interface RenderedToast extends ToastEntry {
  exiting: boolean;
}

const MAX_STACK = 3;

const Toast: React.FC<ToastProps> = ({
  message,
  type,
  isVisible,
  onClose,
  items: externalItems,
  onDismissItem,
}) => {
  const [rendered, setRendered] = useState<RenderedToast[]>([]);
  const seqRef = useRef(1);
  const lastSingleSignatureRef = useRef<string>('');
  const exitTimersRef = useRef<Map<number, number>>(new Map());
  const slotRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const prevTopsRef = useRef<Map<number, number>>(new Map());
  const moveCleanupRef = useRef<Map<number, () => void>>(new Map());

  const animateEnabled = Boolean(TOAST_CONFIG.ANIMATE);
  const progressEnabled = Boolean(TOAST_CONFIG.PROGRESS);

  const removeToastById = useCallback((id: number) => {
    const existingTimer = exitTimersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      exitTimersRef.current.delete(id);
    }
    setRendered((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleExitFallback = useCallback(
    (id: number) => {
      if (exitTimersRef.current.has(id)) return;
      const timer = window.setTimeout(() => {
        exitTimersRef.current.delete(id);
        setRendered((prev) => prev.filter((t) => t.id !== id));
      }, TOAST_CONFIG.EXIT_FALLBACK_MS);
      exitTimersRef.current.set(id, timer);
    },
    []
  );

  // Clean up any pending timers on unmount.
  useEffect(() => {
    return () => {
      exitTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      exitTimersRef.current.clear();
      moveCleanupRef.current.forEach((cleanup) => cleanup());
      moveCleanupRef.current.clear();
    };
  }, []);

  // Support both stacked `items` mode and legacy single-toast `{ message, type, isVisible }` mode.
  useEffect(() => {
    const canAnimate = Boolean(TOAST_CONFIG.ANIMATE);

    if (externalItems) {
      const visibleSlice = externalItems.slice(-MAX_STACK);
      const activeIds = new Set(visibleSlice.map((t) => t.id));

      setRendered((prev) => {
        const next: RenderedToast[] = [];
        for (const old of prev) {
          if (activeIds.has(old.id)) {
            const fresh = visibleSlice.find((t) => t.id === old.id)!;
            const existingTimer = exitTimersRef.current.get(old.id);
            if (existingTimer !== undefined) {
              window.clearTimeout(existingTimer);
              exitTimersRef.current.delete(old.id);
            }
            next.push({ ...fresh, exiting: false });
          } else if (canAnimate) {
            next.push({ ...old, exiting: true });
          }
        }
        for (const item of visibleSlice) {
          if (!next.some((t) => t.id === item.id)) {
            next.push({ ...item, exiting: false });
          }
        }
        return next;
      });
      return;
    }

    // Legacy single-toast mode
    if (isVisible && message) {
      const sig = `${type}:${message}`;
      if (sig === lastSingleSignatureRef.current) return;
      lastSingleSignatureRef.current = sig;
      const id = seqRef.current++;
      setRendered((prev) => [
        ...prev.slice(-(MAX_STACK - 1)).map((t) => ({ ...t })),
        { id, message, type, exiting: false },
      ]);
    } else if (!isVisible) {
      lastSingleSignatureRef.current = '';
      if (!canAnimate) {
        setRendered([]);
      } else {
        setRendered((prev) => prev.map((t) => ({ ...t, exiting: true })));
      }
    }
  }, [externalItems, isVisible, message, type]);

  // Arm a per-toast 250ms fallback timer for every exiting toast so DOM cleanup can never stall.
  useEffect(() => {
    const exitingIds = new Set<number>();
    for (const item of rendered) {
      if (item.exiting) {
        exitingIds.add(item.id);
        scheduleExitFallback(item.id);
      }
    }
    exitTimersRef.current.forEach((timer, id) => {
      if (!exitingIds.has(id)) {
        window.clearTimeout(timer);
        exitTimersRef.current.delete(id);
      }
    });
  }, [rendered, scheduleExitFallback]);

  // FLIP stacking glide: when a toast is added or removed, smoothly glide sibling toasts
  // into their new vertical positions using `transform` ONLY (180ms, no height/margin/top animation).
  useLayoutEffect(() => {
    const nextTops = new Map<number, number>();
    const canGlide = Boolean(TOAST_CONFIG.ANIMATE) && !prefersReducedMotion();

    for (const item of rendered) {
      const el = slotRefs.current.get(item.id);
      if (!el) continue;

      const rect = el.getBoundingClientRect();
      nextTops.set(item.id, rect.top);

      if (!canGlide || item.exiting) continue;

      const prevTop = prevTopsRef.current.get(item.id);
      if (prevTop === undefined) continue;

      const deltaY = prevTop - rect.top;
      if (Math.abs(deltaY) < 0.5) continue;

      // Cancel any prior glide cleanup on this slot.
      moveCleanupRef.current.get(item.id)?.();

      el.style.transition = 'none';
      el.style.willChange = 'transform';
      el.style.transform = `translate3d(0, ${deltaY}px, 0)`;

      // Flush inverted position so the browser transitions cleanly back to 0.
      void el.getBoundingClientRect();

      el.style.transition = `transform ${TOAST_CONFIG.MOVE_MS}ms ease-out`;
      el.style.transform = 'translate3d(0, 0, 0)';

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        el.removeEventListener('transitionend', onTransitionEnd);
        window.clearTimeout(fallbackTimer);
        el.style.transition = '';
        el.style.transform = '';
        el.style.willChange = '';
        if (moveCleanupRef.current.get(item.id) === cleanup) {
          moveCleanupRef.current.delete(item.id);
        }
      };

      const onTransitionEnd = (event: TransitionEvent) => {
        if (event.target === el && event.propertyName === 'transform') {
          cleanup();
        }
      };

      el.addEventListener('transitionend', onTransitionEnd);
      const fallbackTimer = window.setTimeout(cleanup, TOAST_CONFIG.MOVE_MS + 60);
      moveCleanupRef.current.set(item.id, cleanup);
    }

    prevTopsRef.current = nextTops;
  }, [rendered]);

  const handleDismiss = useCallback(
    (id: number) => {
      if (onDismissItem) {
        onDismissItem(id);
        return;
      }
      if (!TOAST_CONFIG.ANIMATE) {
        removeToastById(id);
      } else {
        setRendered((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
      }
      onClose();
    },
    [onDismissItem, onClose, removeToastById]
  );

  if (rendered.length === 0) return null;

  const stackStyle = {
    isolation: 'isolate',
    '--toast-enter-ms': `${TOAST_CONFIG.ENTER_MS}ms`,
    '--toast-exit-ms': `${TOAST_CONFIG.EXIT_MS}ms`,
    '--toast-move-ms': `${TOAST_CONFIG.MOVE_MS}ms`,
  } as React.CSSProperties;

  const stackElement = (
    <div
      data-toast-root=""
      data-toast-animate={animateEnabled ? 'true' : 'false'}
      className="pointer-events-none fixed bottom-4 inset-x-4 sm:inset-x-auto sm:bottom-5 sm:left-5 z-[99999] sm:w-[calc(100%-2.5rem)] max-w-[432px] mx-auto sm:mx-0 flex flex-col items-center sm:items-start gap-2.5"
      style={stackStyle}
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {rendered.map((entry) => (
        <div
          key={entry.id}
          ref={(el) => {
            if (el) slotRefs.current.set(entry.id, el);
            else slotRefs.current.delete(entry.id);
          }}
          className="toast-slot flex justify-center sm:justify-start"
        >
          <ToastCard
            entry={entry}
            exiting={entry.exiting}
            animateEnabled={animateEnabled}
            progressEnabled={progressEnabled}
            onDismiss={handleDismiss}
            onExitComplete={removeToastById}
          />
        </div>
      ))}
    </div>
  );

  return createPortal(stackElement, document.body);
};

export default Toast;
