import React, { useCallback, useEffect, useState } from 'react';
import Toast, { ToastEntry, ToastType } from '../components/Toast';

type Listener = (entry: ToastEntry) => void;
const listeners = new Set<Listener>();
let nextId = 1;

/**
 * Push a toast notification without triggering a re-render of App, Sidebar,
 * Header, or the active view. Only `<ToastHost />` re-renders.
 */
export const emitToast = (message: string, type: ToastType = 'success') => {
  const entry: ToastEntry = { id: nextId++, message, type };
  listeners.forEach((fn) => fn(entry));
};

export const ToastHost: React.FC = React.memo(() => {
  const [queue, setQueue] = useState<ToastEntry[]>([]);

  useEffect(() => {
    const onToast: Listener = (entry) => {
      setQueue((prev) => [...prev.slice(-2), entry]);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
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
