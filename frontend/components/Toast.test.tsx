import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import Toast, { ToastEntry } from './Toast';
import { ToastHost, emitToast, emitValidationToast, toastPromise } from '../utils/toastBus';
import {
  TOAST_CONFIG,
  ANIMATE,
  ENTER_MS,
  EXIT_MS,
  MOVE_MS,
  PROGRESS,
  VALIDATION_MIN_DURATION_MS,
} from '../config/toast';

const toastCss = readFileSync(path.resolve(__dirname, '..', 'toast.css'), 'utf8');

const stubReducedMotion = (reduced: boolean) => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: reduced && query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  );
};

describe('Facebook-style Toast motion system', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TOAST_CONFIG.ANIMATE = true;
    TOAST_CONFIG.PROGRESS = true;
    TOAST_CONFIG.ENTER_MS = 200;
    TOAST_CONFIG.EXIT_MS = 150;
    TOAST_CONFIG.MOVE_MS = 180;
    TOAST_CONFIG.EXIT_FALLBACK_MS = 250;
    stubReducedMotion(false);
  });

  afterEach(() => {
    TOAST_CONFIG.ANIMATE = true;
    TOAST_CONFIG.PROGRESS = true;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exposes all timing and behavior flags from config/toast.js', () => {
    expect(ANIMATE).toBe(true);
    expect(ENTER_MS).toBe(200);
    expect(EXIT_MS).toBe(150);
    expect(MOVE_MS).toBe(180);
    expect(PROGRESS).toBe(true);
  });

  it('isolates all keyframes and classes in toast.css under [data-toast-root] with toast- prefixes and transform/opacity only', () => {
    const keyframes = [...toastCss.matchAll(/@keyframes\s+([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    expect(keyframes.length).toBeGreaterThanOrEqual(7);
    for (const name of keyframes) {
      expect(name.startsWith('toast-')).toBe(true);
    }

    // Desktop left slide (-16px), mobile bottom slide (16px), icon pop (0.8 -> 1, 150ms), spinner (800ms linear infinite)
    expect(toastCss).toContain('translate3d(-16px, 0, 0)');
    expect(toastCss).toContain('translate3d(0, 16px, 0)');
    expect(toastCss).toContain('scale3d(0.8, 0.8, 1)');
    expect(toastCss).toContain('toast-icon-pop 150ms ease-out');
    expect(toastCss).toContain('toast-spinner-rotate 800ms linear infinite');
    expect(toastCss).toContain('height: 3px;');
    expect(toastCss).toContain('scaleX(1)');
    expect(toastCss).toContain('scaleX(0)');

    // Performance guard (on rules, excluding comments): no blur, backdrop-filter, box-shadow, or layout property animations
    const cssRulesOnly = toastCss.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(cssRulesOnly).not.toMatch(/backdrop-filter|filter\s*:\s*blur/i);
    expect(cssRulesOnly).not.toMatch(/transition[^;]*(height|margin|top|left|box-shadow)/i);

    // Reduced-motion guard: <=100ms opacity-only fade, static bar, no glide/pop/spinner
    expect(toastCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(toastCss).toContain('animation-duration: 100ms !important;');
  });

  it('clears entering class on animationend and removes exiting toasts on animationend or 250ms fallback', () => {
    const items: ToastEntry[] = [{ id: 10, message: 'Record saved', type: 'success' }];
    const { rerender } = render(
      <Toast message="" type="success" isVisible items={items} onClose={() => {}} />
    );

    const card = document.querySelector('[data-toast-id="10"]') as HTMLElement;
    expect(card).toHaveClass('toast-card--entering');

    // Finishing enter animation drops the entering class (and its will-change)
    fireEvent.animationEnd(card);
    expect(card).not.toHaveClass('toast-card--entering');

    // Removing from items puts card in exiting state until animationend removes it
    rerender(<Toast message="" type="success" isVisible={false} items={[]} onClose={() => {}} />);
    const exitingCard = document.querySelector('[data-toast-id="10"]') as HTMLElement;
    expect(exitingCard).toHaveClass('toast-card--exiting');
    expect(exitingCard).toHaveAttribute('data-state', 'closed');

    fireEvent.animationEnd(exitingCard);
    expect(document.querySelector('[data-toast-id="10"]')).toBeNull();

    // Fallback 250ms removal when animationend never fires
    rerender(
      <Toast
        message=""
        type="info"
        isVisible
        items={[{ id: 11, message: 'Fallback exit', type: 'info' }]}
        onClose={() => {}}
      />
    );
    expect(document.querySelector('[data-toast-id="11"]')).not.toBeNull();
    rerender(<Toast message="" type="info" isVisible={false} items={[]} onClose={() => {}} />);
    expect(document.querySelector('[data-toast-id="11"]')).toHaveClass('toast-card--exiting');

    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(document.querySelector('[data-toast-id="11"]')).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(document.querySelector('[data-toast-id="11"]')).toBeNull();
  });

  it('pauses progress bar and countdown on hover and keyboard focus, and hides bar for persistent & loading toasts', () => {
    const onDismiss = vi.fn();
    render(
      <Toast
        message=""
        type="success"
        isVisible
        items={[
          { id: 1, message: 'Timed toast', type: 'success', duration: 2000 },
          { id: 2, message: 'Persistent toast', type: 'warning', persistent: true },
          { id: 3, message: 'Loading toast', type: 'loading' },
        ]}
        onClose={() => {}}
        onDismissItem={onDismiss}
      />
    );

    const timedCard = document.querySelector('[data-toast-id="1"]') as HTMLElement;
    const persistentCard = document.querySelector('[data-toast-id="2"]') as HTMLElement;
    const loadingCard = document.querySelector('[data-toast-id="3"]') as HTMLElement;

    const timedBar = timedCard.querySelector('.toast-progress-bar') as HTMLElement;
    expect(timedBar).not.toBeNull();
    expect(timedBar.style.animationPlayState).toBe('running');
    expect(persistentCard.querySelector('[data-toast-progress]')).toBeNull();
    expect(loadingCard.querySelector('[data-toast-progress]')).toBeNull();

    // Advance halfway (1000ms), then hover to pause
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.mouseEnter(timedCard);
    expect(timedBar.style.animationPlayState).toBe('paused');

    // Staying hovered past original duration must not dismiss
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    // Focus the dismiss button while mouse leaves: must STAY paused due to focus
    const dismissBtn = timedCard.querySelector('button[aria-label="Dismiss notification"]') as HTMLElement;
    fireEvent.focus(dismissBtn);
    fireEvent.mouseLeave(timedCard);
    expect(timedBar.style.animationPlayState).toBe('paused');

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    // Blur out of the toast resumes the remaining ~1000ms countdown
    fireEvent.blur(dismissBtn, { relatedTarget: document.body });
    expect(timedBar.style.animationPlayState).toBe('running');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDismiss).toHaveBeenCalledWith(1);
    expect(onDismiss).not.toHaveBeenCalledWith(2);
    expect(onDismiss).not.toHaveBeenCalledWith(3);
  });

  it('replaces loading spinner in place with success pop or error icon when toastPromise settles', async () => {
    render(<ToastHost />);

    let resolvePromise!: (val: string) => void;
    const pending = new Promise<string>((res) => {
      resolvePromise = res;
    });

    let settledPromise!: Promise<string>;
    act(() => {
      settledPromise = toastPromise(pending, {
        loading: 'Saving member...',
        success: (name) => `Saved ${name}`,
        error: 'Save failed',
      });
    });

    const card = document.querySelector('[data-toast-card]') as HTMLElement;
    const originalId = card.getAttribute('data-toast-id');
    expect(screen.getByText('Saving member...')).toBeInTheDocument();
    expect(card.querySelector('.toast-icon-spinner')).not.toBeNull();
    expect(card.querySelector('[data-toast-progress]')).toBeNull();

    await act(async () => {
      resolvePromise('Maria Santos');
      await settledPromise;
    });

    const updatedCard = document.querySelector(`[data-toast-id="${originalId}"]`) as HTMLElement;
    expect(updatedCard).toBe(card);
    expect(screen.getByText('Saved Maria Santos')).toBeInTheDocument();
    expect(updatedCard.querySelector('.toast-icon-spinner')).toBeNull();
    expect(updatedCard.querySelector('.toast-icon-success')).not.toBeNull();
    expect(updatedCard.querySelector('.toast-progress-bar')).not.toBeNull();
  });

  it('glides sibling toasts via transform-only FLIP (180ms) on stack changes and skips glide under reduced motion', () => {
    let topForId1 = 200;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      const card = this.querySelector('[data-toast-id="1"]');
      const top = card ? topForId1 : 280;
      return new DOMRect(20, top, 360, 72);
    });

    const { rerender } = render(
      <Toast
        message=""
        type="info"
        isVisible
        items={[{ id: 1, message: 'First', type: 'info' }]}
        onClose={() => {}}
      />
    );

    // Add second toast -> toast #1 moves up from y=200 to y=120
    topForId1 = 120;
    rerender(
      <Toast
        message=""
        type="info"
        isVisible
        items={[
          { id: 1, message: 'First', type: 'info' },
          { id: 2, message: 'Second', type: 'success' },
        ]}
        onClose={() => {}}
      />
    );

    const slot1 = document.querySelector('[data-toast-id="1"]')?.parentElement as HTMLElement;
    expect(slot1.style.transition).toBe('transform 180ms ease-out');
    expect(slot1.style.transform).toBe('translate3d(0, 0, 0)');
    expect(slot1.style.height).toBe('');
    expect(slot1.style.margin).toBe('');

    // Cleanup on transitionend clears will-change and inline transform
    act(() => {
      const ev = new Event('transitionend', { bubbles: true }) as TransitionEvent;
      Object.defineProperty(ev, 'propertyName', { value: 'transform' });
      slot1.dispatchEvent(ev);
    });
    expect(slot1.style.willChange).toBe('');
    expect(slot1.style.transition).toBe('');

    // Under prefers-reduced-motion: reduce, FLIP glide is skipped completely
    stubReducedMotion(true);
    topForId1 = 40;
    rerender(
      <Toast
        message=""
        type="info"
        isVisible
        items={[
          { id: 1, message: 'First', type: 'info' },
          { id: 2, message: 'Second', type: 'success' },
          { id: 3, message: 'Third', type: 'warning' },
        ]}
        onClose={() => {}}
      />
    );
    expect(slot1.style.transition).toBe('');
    expect(slot1.style.transform).toBe('');
    rectSpy.mockRestore();
  });

  it('restores fully instant toasts when ANIMATE=false while keeping identical auto-dismiss timing', () => {
    TOAST_CONFIG.ANIMATE = false;
    const onDismiss = vi.fn();

    const { rerender } = render(
      <Toast
        message=""
        type="success"
        isVisible
        items={[{ id: 50, message: 'Instant toast', type: 'success', duration: 1500 }]}
        onClose={() => {}}
        onDismissItem={onDismiss}
      />
    );

    const root = document.querySelector('[data-toast-root]') as HTMLElement;
    const card = document.querySelector('[data-toast-id="50"]') as HTMLElement;
    expect(root).toHaveAttribute('data-toast-animate', 'false');
    expect(card).not.toHaveClass('toast-card--entering');

    // Auto-dismiss still fires at the exact 1500ms mark
    act(() => {
      vi.advanceTimersByTime(1499);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledWith(50);

    // Removing the item removes it from the DOM instantaneously (no exiting phase)
    rerender(<Toast message="" type="success" isVisible={false} items={[]} onClose={() => {}} />);
    expect(document.querySelector('[data-toast-id="50"]')).toBeNull();
  });

  it('supports emitToast returning id and ToastHost rendering notifications cleanly', () => {
    render(<ToastHost />);
    let id = 0;
    act(() => {
      id = emitToast('Profile updated', 'success');
    });
    expect(id).toBeGreaterThan(0);
    expect(screen.getByText('Profile updated')).toBeInTheDocument();
  });

  it('renders grouped validation toast with count title, subtitle, max 3 clean labels, "and N more", 44x44 close button, and >=14px body text', () => {
    expect(VALIDATION_MIN_DURATION_MS).toBeGreaterThanOrEqual(8000);
    render(<ToastHost />);

    act(() => {
      emitValidationToast([
        { fieldId: 'field-osca', label: 'OSCA ID is required' },
        { fieldId: 'field-last', label: 'Last Name is required' },
        { fieldId: 'field-first', label: 'First Name is required' },
        { fieldId: 'field-dob', label: 'Date of Birth is required' },
        { fieldId: 'field-phone', label: 'Phone Number is required' },
      ]);
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('data-toast-variant', 'validation');
    expect(screen.getByText('5 required fields are missing')).toBeInTheDocument();
    expect(screen.getByText('Please complete these fields to continue:')).toBeInTheDocument();

    // Only clean field labels (no repeated "is required"), max 3 buttons shown, then "and 2 more"
    expect(alert.textContent).not.toMatch(/is required/i);
    expect(screen.getByRole('button', { name: 'OSCA ID' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last Name' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'First Name' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Date of Birth' })).not.toBeInTheDocument();
    expect(screen.getByText('and 2 more')).toBeInTheDocument();

    // Close button meets >= 44x44px hit target
    const closeBtn = screen.getByRole('button', { name: 'Dismiss notification' });
    expect(closeBtn.style.minWidth).toBe('44px');
    expect(closeBtn.style.minHeight).toBe('44px');
    expect(closeBtn).toHaveClass('w-11', 'h-11');

    // Body text uses >= 14px typography
    expect(screen.getByText('Please complete these fields to continue:').className).toContain('text-[14px]');
    expect(screen.getByRole('button', { name: 'Last Name' }).className).toContain('text-[14px]');
    expect(screen.getByText('and 2 more').className).toContain('text-[14px]');
  });

  it('scrolls to and focuses the target field when a validation toast item is clicked', () => {
    const scrollIntoViewMock = vi.fn();
    render(
      <div>
        <input id="target-first-name" type="text" aria-label="First Name" />
        <ToastHost />
      </div>
    );

    const input = document.getElementById('target-first-name') as HTMLInputElement;
    input.scrollIntoView = scrollIntoViewMock;

    act(() => {
      emitValidationToast([
        { fieldId: 'target-first-name', label: 'First Name' },
      ]);
    });

    expect(screen.getByText('1 required field is missing')).toBeInTheDocument();
    const fieldButton = screen.getByRole('button', { name: 'First Name' });
    fireEvent.click(fieldButton);

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(input).toHaveFocus();
  });

  it('enforces minimum 8s duration, pauses on hover/focus, and is manually dismissible for validation toasts', () => {
    const onDismiss = vi.fn();
    render(
      <Toast
        message=""
        type="error"
        isVisible
        items={[
          {
            id: 99,
            message: '3 required fields are missing',
            type: 'error',
            duration: 2000, // shorter duration must be clamped up to >= 8000ms
            validationErrors: [
              { fieldId: 'f1', label: 'Last Name' },
              { fieldId: 'f2', label: 'First Name' },
              { fieldId: 'f3', label: 'Date of Birth' },
            ],
          },
        ]}
        onClose={() => {}}
        onDismissItem={onDismiss}
      />
    );

    const card = screen.getByRole('alert');
    expect(screen.getByText('3 required fields are missing')).toBeInTheDocument();

    // Still open after 7999ms
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    // Hover pauses countdown beyond 8000ms
    fireEvent.mouseEnter(card);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    // Leaving hover resumes remaining ~1000ms
    fireEvent.mouseLeave(card);
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledWith(99);
  });
});
