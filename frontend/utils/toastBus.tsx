import React, { useCallback, useEffect, useState } from 'react';
import Toast, { ToastEntry, ToastType, ValidationFieldError } from '../components/Toast';
import { TOAST_CONFIG } from '../config/toast';

export type { ValidationFieldError };

export interface ToastOptions {
  persistent?: boolean;
  duration?: number;
}

export interface ToastUpdate {
  message?: string;
  type?: ToastType;
  persistent?: boolean;
  duration?: number;
}

type ToastBusEvent =
  | { action: 'add'; entry: ToastEntry }
  | { action: 'update'; id: number; patch: ToastUpdate }
  | { action: 'dismiss'; id: number }
  | { action: 'clear' };

type Listener = (event: ToastBusEvent) => void;
const listeners = new Set<Listener>();
let nextId = 1;

const broadcast = (event: ToastBusEvent) => {
  listeners.forEach((fn) => fn(event));
};

/**
 * Push a toast notification without triggering a re-render of App, Sidebar,
 * Header, or the active view. Only `<ToastHost />` re-renders.
 */
export const emitToast = (
  message: string,
  type: ToastType = 'success',
  options?: ToastOptions
): number => {
  const id = nextId++;
  const entry: ToastEntry = {
    id,
    message,
    type,
    persistent: options?.persistent,
    duration: options?.duration,
  };
  broadcast({ action: 'add', entry });
  return id;
};

/**
 * Push a grouped form validation toast with clickable field-focus links.
 * Enforces at least 8 seconds auto-dismiss duration and replaces any prior
 * active validation toast so repeated submit clicks stay clean.
 */
export const emitValidationToast = (
  errors: ValidationFieldError[],
  options?: ToastOptions
): number => {
  const id = nextId++;
  const count = errors.length;
  const duration = Math.max(
    options?.duration ?? TOAST_CONFIG.VALIDATION_MIN_DURATION_MS,
    TOAST_CONFIG.VALIDATION_MIN_DURATION_MS
  );
  const entry: ToastEntry = {
    id,
    type: 'error',
    message:
      count === 1
        ? '1 required field is missing'
        : `${count} required fields are missing`,
    validationErrors: errors,
    persistent: options?.persistent,
    duration,
  };
  broadcast({ action: 'add', entry });
  return id;
};

/** Update an active toast in place (e.g., loading spinner -> success or error). */
export const updateToast = (id: number, patch: ToastUpdate): void => {
  broadcast({ action: 'update', id, patch });
};

/** Dismiss a specific toast by ID. */
export const dismissToast = (id: number): void => {
  broadcast({ action: 'dismiss', id });
};

/**
 * Display a loading toast and replace its icon/message in place once the
 * promise resolves or rejects.
 */
export const toastPromise = async <T,>(
  promise: Promise<T>,
  messages: {
    loading: string;
    success: string | ((value: T) => string);
    error: string | ((reason: unknown) => string);
  },
  options?: ToastOptions
): Promise<T> => {
  const id = emitToast(messages.loading, 'loading', { persistent: true });
  try {
    const value = await promise;
    const successMsg =
      typeof messages.success === 'function' ? messages.success(value) : messages.success;
    updateToast(id, {
      type: 'success',
      message: successMsg,
      persistent: options?.persistent ?? false,
      duration: options?.duration,
    });
    return value;
  } catch (err) {
    const errorMsg = typeof messages.error === 'function' ? messages.error(err) : messages.error;
    updateToast(id, {
      type: 'error',
      message: errorMsg,
      persistent: options?.persistent ?? false,
      duration: options?.duration,
    });
    throw err;
  }
};

export const ToastHost: React.FC = React.memo(() => {
  const [queue, setQueue] = useState<ToastEntry[]>([]);

  useEffect(() => {
    const onEvent: Listener = (event) => {
      if (event.action === 'add') {
        setQueue((prev) => {
          const base = event.entry.validationErrors?.length
            ? prev.filter((item) => !item.validationErrors?.length)
            : prev;
          return [...base.slice(-2), event.entry];
        });
      } else if (event.action === 'update') {
        setQueue((prev) =>
          prev.map((item) => (item.id === event.id ? { ...item, ...event.patch } : item))
        );
      } else if (event.action === 'dismiss') {
        setQueue((prev) => prev.filter((item) => item.id !== event.id));
      } else if (event.action === 'clear') {
        setQueue([]);
      }
    };
    listeners.add(onEvent);
    return () => {
      listeners.delete(onEvent);
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    setQueue([]);
  }, []);

  const latest = queue[queue.length - 1];

  return (
    <Toast
      message={latest?.message ?? ''}
      type={latest?.type ?? 'info'}
      isVisible={queue.length > 0}
      onClose={clear}
      items={queue}
      onDismissItem={dismiss}
    />
  );
});

ToastHost.displayName = 'ToastHost';
