import React, { useEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { DURATION, shouldAnimate } from '../motion/tokens';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastEntry {
  id: number;
  message: string;
  type: ToastType;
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

const toastConfig = {
  success: {
    icon: CheckCircle2,
    label: 'Success',
    accent: 'bg-emerald-500',
    iconClass: 'text-emerald-600',
    progressGradient: 'from-emerald-500 to-emerald-400',
    itemBulletBg: 'bg-emerald-500',
  },
  error: {
    icon: AlertCircle,
    label: 'Action Required',
    accent: 'bg-rose-500',
    iconClass: 'text-rose-500',
    progressGradient: 'from-rose-500 to-rose-400',
    itemBulletBg: 'bg-rose-500',
  },
  warning: {
    icon: AlertTriangle,
    label: 'Attention',
    accent: 'bg-amber-500',
    iconClass: 'text-amber-500',
    progressGradient: 'from-amber-500 to-amber-400',
    itemBulletBg: 'bg-amber-500',
  },
  info: {
    icon: Info,
    label: 'Notice',
    accent: 'bg-blue-500',
    iconClass: 'text-blue-500',
    progressGradient: 'from-blue-500 to-blue-400',
    itemBulletBg: 'bg-blue-500',
  },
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

interface ToastCardProps {
  entry: ToastEntry;
  exiting: boolean;
  onDismiss: (id: number) => void;
}

const AUTO_DISMISS_MS = 2600;

const ToastCard: React.FC<ToastCardProps> = ({ entry, exiting, onDismiss }) => {
  const [isPaused, setIsPaused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  const timerRef = useRef<number | null>(null);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(0);

  onDismissRef.current = onDismiss;

  const { isList, header, items } = useMemo(() => parseToastBody(entry.message), [entry.message]);

  useEffect(() => {
    if (exiting) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      return;
    }

    remainingRef.current = AUTO_DISMISS_MS;
    startedAtRef.current = Date.now();
    setIsPaused(false);

    timerRef.current = window.setTimeout(() => {
      onDismissRef.current(entry.id);
    }, AUTO_DISMISS_MS);

    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [entry.id, exiting]);

  const handleMouseEnter = () => {
    if (!isPaused && timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      setIsPaused(true);
    }
  };

  const handleMouseLeave = () => {
    if (isPaused && remainingRef.current > 0 && !exiting) {
      startedAtRef.current = Date.now();
      setIsPaused(false);
      timerRef.current = window.setTimeout(() => {
        onDismissRef.current(entry.id);
      }, remainingRef.current);
    }
  };

  const config = toastConfig[entry.type];
  const Icon = config.icon;

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-state={exiting ? 'closed' : 'open'}
      style={{ maxWidth: isList ? '420px' : '360px' }}
      className="motion-toast pointer-events-auto relative w-full overflow-hidden bg-white/98 border border-slate-200/80 shadow-[0_10px_35px_-12px_rgba(15,23,42,0.25)] rounded-xl"
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${config.accent}`} />
      <div className="px-4 py-3.5 pl-5">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon className={`${config.iconClass} shrink-0`} size={18} strokeWidth={2.2} />
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-slate-800 leading-tight">{config.label}</p>
              {isList && header && <p className="text-[11px] text-slate-400 mt-0.5">{header}</p>}
            </div>
          </div>

          {/* Dismiss Button */}
          <button
            type="button"
            onClick={() => onDismiss(entry.id)}
            className="shrink-0 w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
            aria-label="Dismiss notification"
          >
            <X size={14} strokeWidth={2.2} />
          </button>
        </div>

        {/* Body Content */}
        {isList ? (
          <div className="mt-2.5 space-y-1.5 pl-7">
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-[12px] font-medium text-slate-600">
                <span className={`w-1.5 h-1.5 rounded-full ${config.itemBulletBg} shrink-0`} />
                <span className="leading-tight">{item}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px] font-medium leading-relaxed text-slate-600 mt-1.5 pl-7 break-words">
            {entry.message}
          </p>
        )}
      </div>

      {/* GPU-Accelerated Countdown Progress Bar */}
      <div className="h-[2px] bg-slate-100 w-full overflow-hidden">
        <div
          key={entry.id}
          className={`h-full w-full bg-gradient-to-r ${config.progressGradient} toast-progress-bar`}
          style={{
            animationDuration: `${AUTO_DISMISS_MS}ms`,
            animationPlayState: isPaused ? 'paused' : 'running',
          }}
        />
      </div>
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

  // Support both stacked `items` mode and legacy single-toast `{ message, type, isVisible }` mode.
  useEffect(() => {
    if (externalItems) {
      const visibleSlice = externalItems.slice(-MAX_STACK);
      const activeIds = new Set(visibleSlice.map((t) => t.id));

      setRendered((prev) => {
        const next: RenderedToast[] = [];
        for (const old of prev) {
          if (activeIds.has(old.id)) {
            const fresh = visibleSlice.find((t) => t.id === old.id)!;
            next.push({ ...fresh, exiting: false });
          } else if (!old.exiting && shouldAnimate()) {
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
      if (!shouldAnimate()) {
        setRendered([]);
      } else {
        setRendered((prev) => prev.map((t) => ({ ...t, exiting: true })));
      }
    }
  }, [externalItems, isVisible, message, type]);

  // Clean up exiting cards after DURATION.base
  useEffect(() => {
    if (!rendered.some((t) => t.exiting)) return;
    const timer = window.setTimeout(
      () => setRendered((prev) => prev.filter((t) => !t.exiting)),
      shouldAnimate() ? DURATION.base : 0
    );
    return () => window.clearTimeout(timer);
  }, [rendered]);

  const handleDismiss = (id: number) => {
    if (onDismissItem) {
      onDismissItem(id);
      return;
    }
    if (!shouldAnimate()) {
      setRendered((prev) => prev.filter((t) => t.id !== id));
    } else {
      setRendered((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    }
    onClose();
  };

  if (rendered.length === 0) return null;

  const stackElement = (
    <div
      className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-[99999] w-[calc(100%-32px)] max-w-[420px] flex flex-col items-center gap-2.5"
      style={{ isolation: 'isolate' }}
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {rendered.map((entry) => (
        <ToastCard key={entry.id} entry={entry} exiting={entry.exiting} onDismiss={handleDismiss} />
      ))}
    </div>
  );

  return createPortal(stackElement, document.body);
};

export default Toast;
