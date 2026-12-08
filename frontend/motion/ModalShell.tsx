import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePresence } from './usePresence';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(',');

/* ---- Shared, ref-counted state across every open dialog ---------------- */

// Topmost dialog last. Only the topmost one traps focus and handles Escape.
const dialogStack: symbol[] = [];
let scrollLockCount = 0;
let savedBodyOverflow = '';

const lockScroll = () => {
  if (scrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
};

const unlockScroll = () => {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
  }
};

const getFocusable = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('inert') && el.getClientRects().length > 0
  );

export interface ModalShellProps {
  open: boolean;
  /** Called on Escape (and backdrop click when `closeOnBackdrop`). */
  onClose?: () => void;
  children: React.ReactNode;
  /** Full class list for the fixed backdrop (position, z-index, colour, padding). */
  backdropClassName?: string;
  /** Class list for the dialog panel. */
  panelClassName?: string;
  closeOnEscape?: boolean;
  closeOnBackdrop?: boolean;
  role?: 'dialog' | 'alertdialog';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  /** Element to focus on open. Defaults to the first autofocused element, else the panel. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Optional sibling rendered inside the backdrop before the dialog panel (e.g. hidden print sheet). */
  beforePanel?: React.ReactNode;
  /** Portal container. Defaults to #modal-root, then document.body. Pass `null` to render inline. */
  container?: Element | null;
  panelProps?: React.HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | undefined>;
  backdropProps?: React.HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | undefined>;
}

const DEFAULT_BACKDROP =
  'fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50';

const MODAL_FADE_MS = 400;

/* ---- Lightweight trigger-origin tracker for "motion from where it came" --- */
let lastPointerOrigin: { x: number; y: number; ts: number } | null = null;
let pointerTrackerAttached = false;

const ensurePointerOriginTracker = () => {
  if (pointerTrackerAttached || typeof window === 'undefined') return;
  pointerTrackerAttached = true;
  window.addEventListener(
    'pointerdown',
    (event) => {
      lastPointerOrigin = { x: event.clientX, y: event.clientY, ts: Date.now() };
    },
    { capture: true, passive: true }
  );
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const computeOriginOffset = (): { dx: string; dy: string } => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { dx: '0px', dy: '14px' };
  }

  let originX: number | null = null;
  let originY: number | null = null;

  // Prefer the exact recent pointer location; fall back to focused trigger for keyboard users.
  if (lastPointerOrigin && Date.now() - lastPointerOrigin.ts < 600) {
    originX = lastPointerOrigin.x;
    originY = lastPointerOrigin.y;
  } else {
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && active !== document.documentElement) {
      const rect = active.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        originX = rect.left + rect.width / 2;
        originY = rect.top + rect.height / 2;
      }
    }
  }

  if (originX === null || originY === null) {
    return { dx: '0px', dy: '14px' };
  }

  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const dx = Math.round(clamp((originX - cx) * 0.24, -140, 140));
  const dy = Math.round(clamp((originY - cy) * 0.24, -100, 100));
  return { dx: `${dx}px`, dy: `${dy}px` };
};

/**
 * Accessible, origin-aware dialog shell.
 *
 * - Smooth 0.4s GPU fade-in/fade-out gliding from and back toward the trigger
 *   element/click position (zero backdrop blur so it stays locked at 60fps).
 * - Freezes the last children during fade-out so clearing modal state on close
 *   never causes empty flicker.
 * - Focus trap, Escape to close, focus restore, ref-counted body scroll lock.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  open,
  onClose,
  children,
  backdropClassName = DEFAULT_BACKDROP,
  panelClassName = '',
  closeOnEscape = true,
  closeOnBackdrop = false,
  role = 'dialog',
  ariaLabel,
  ariaLabelledBy,
  initialFocusRef,
  beforePanel,
  container,
  panelProps,
  backdropProps,
}) => {
  ensurePointerOriginTracker();

  const { mounted, state } = usePresence(open, MODAL_FADE_MS);
  const panelRef = useRef<HTMLDivElement>(null);
  const idRef = useRef<symbol>(Symbol('dialog'));
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  onCloseRef.current = onClose;
  closeOnEscapeRef.current = closeOnEscape;

  // Capture trigger origin once on open so enter glides from it and exit glides back to it.
  const wasOpenRef = useRef(false);
  const originOffsetRef = useRef<{ dx: string; dy: string }>({ dx: '0px', dy: '14px' });
  if (open && !wasOpenRef.current) {
    originOffsetRef.current = computeOriginOffset();
  }
  wasOpenRef.current = open;

  // Keep the last rendered children visible while fading out.
  const lastChildrenRef = useRef<React.ReactNode>(children);
  const lastBeforePanelRef = useRef<React.ReactNode>(beforePanel);
  if (open) {
    lastChildrenRef.current = children;
    lastBeforePanelRef.current = beforePanel;
  }
  const content = open ? children : lastChildrenRef.current;
  const beforePanelContent = open ? beforePanel : lastBeforePanelRef.current;

  useEffect(() => {
    if (!open) return;

    const id = idRef.current;
    const restoreTarget = document.activeElement as HTMLElement | null;
    dialogStack.push(id);
    lockScroll();

    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      const target =
        initialFocusRef?.current ??
        panel.querySelector<HTMLElement>('[autofocus],[data-autofocus]') ??
        panel;
      target.focus({ preventScroll: true });
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== id) return;
      const currentPanel = panelRef.current;
      if (!currentPanel) return;

      if (event.key === 'Escape') {
        if (closeOnEscapeRef.current && onCloseRef.current) {
          event.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable(currentPanel);
      if (focusable.length === 0) {
        event.preventDefault();
        currentPanel.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === currentPanel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (!currentPanel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const index = dialogStack.lastIndexOf(id);
      if (index !== -1) dialogStack.splice(index, 1);
      unlockScroll();
      if (restoreTarget && restoreTarget.isConnected && typeof restoreTarget.focus === 'function') {
        restoreTarget.focus({ preventScroll: true });
      }
    };
    // initialFocusRef is read once on open by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!mounted) return null;

  const tree = (
    <div
      {...backdropProps}
      className={`motion-backdrop overscroll-contain ${backdropClassName}`}
      data-state={state}
      onMouseDown={(event) => {
        backdropProps?.onMouseDown?.(event);
        if (closeOnBackdrop && open && event.target === event.currentTarget) {
          onCloseRef.current?.();
        }
      }}
    >
      {beforePanelContent}
      <div
        {...panelProps}
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        tabIndex={-1}
        style={
          {
            '--modal-dx': originOffsetRef.current.dx,
            '--modal-dy': originOffsetRef.current.dy,
            ...panelProps?.style,
          } as React.CSSProperties
        }
        className={`motion-dialog outline-none ${panelClassName}`}
        data-state={state}
      >
        {content}
      </div>
    </div>
  );

  if (container === null) return tree;
  const target =
    container ??
    (typeof document !== 'undefined'
      ? document.getElementById('modal-root') || document.body
      : null);
  return target ? createPortal(tree, target) : tree;
};

export default ModalShell;
