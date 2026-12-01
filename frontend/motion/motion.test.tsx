import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React, { useState } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  DURATION,
  EASING,
  motionMs,
  prefersReducedMotion,
  staggerDelay,
  STAGGER_MAX_ITEMS,
  STAGGER_STEP_MS,
} from './tokens';
import { ModalShell } from './ModalShell';
import { usePresence } from './usePresence';
import { useReducedMotion } from './useReducedMotion';
import Toast from '../components/Toast';

const css = readFileSync(path.resolve(__dirname, 'motion.css'), 'utf8');

const cssVar = (name: string) => {
  const match = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return match?.[1].trim();
};

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

describe('motion tokens', () => {
  it('keeps CSS duration variables in sync with JS DURATION', () => {
    for (const [name, ms] of Object.entries(DURATION)) {
      expect(cssVar(`motion-${name}`), `--motion-${name}`).toBe(`${ms}ms`);
    }
  });

  it('keeps CSS easing variables in sync with JS EASING', () => {
    for (const [name, curve] of Object.entries(EASING)) {
      expect(cssVar(`ease-${kebab(name)}`), `--ease-${kebab(name)}`).toBe(curve);
    }
  });

  it('respects the duration budget (<=500ms)', () => {
    for (const ms of Object.values(DURATION)) expect(ms).toBeLessThanOrEqual(500);
  });

  it('caps stagger delays', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(2)).toBe(2 * STAGGER_STEP_MS);
    expect(staggerDelay(99)).toBe(STAGGER_MAX_ITEMS * STAGGER_STEP_MS);
  });

  it('never animates layout properties in motion.css', () => {
    const transitions = css.match(/transition(-property)?:[^;]+;/g) ?? [];
    for (const rule of transitions) {
      expect(rule).not.toMatch(/\b(width|height|top|left|right|bottom|margin|padding)\b/);
    }
  });

  it('includes visible keyboard focus-visible and prefers-reduced-motion rules', () => {
    expect(css).toContain(':focus-visible');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});

describe('reduced motion fallback', () => {
  afterEach(() => {
    delete (window as any).matchMedia;
  });

  const ReducedProbe: React.FC = () => {
    const reduced = useReducedMotion();
    return <span data-testid="reduced">{String(reduced)}</span>;
  };

  it('collapses durations to 0ms and reports reduced motion when OS preference is set', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    expect(prefersReducedMotion()).toBe(true);
    expect(motionMs('slow')).toBe(0);
    render(<ReducedProbe />);
    expect(screen.getByTestId('reduced')).toHaveTextContent('true');
  });
});

describe('usePresence', () => {
  afterEach(() => {
    vi.useRealTimers();
    delete (window as any).matchMedia;
  });

  const Probe: React.FC<{ open: boolean }> = ({ open }) => {
    const { mounted, state } = usePresence(open, 200);
    return mounted ? <div data-testid="probe" data-state={state} /> : null;
  };

  it('unmounts immediately when motion is unavailable', () => {
    const { rerender } = render(<Probe open />);
    expect(screen.getByTestId('probe')).toHaveAttribute('data-state', 'open');
    rerender(<Probe open={false} />);
    expect(screen.queryByTestId('probe')).toBeNull();
  });

  it('keeps the element mounted for the exit animation when motion is allowed', () => {
    vi.useFakeTimers();
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
    const { rerender } = render(<Probe open />);
    rerender(<Probe open={false} />);
    expect(screen.getByTestId('probe')).toHaveAttribute('data-state', 'closed');
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByTestId('probe')).toBeNull();
  });
});

describe('ModalShell accessibility & focus trap', () => {
  const Harness: React.FC = () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        <ModalShell open={open} onClose={() => setOpen(false)} ariaLabel="Test dialog" container={null}>
          <button>first</button>
          <button>last</button>
        </ModalShell>
      </>
    );
  };

  it('opens as an accessible dialog, locks scroll, traps Tab focus, closes on Escape and restores focus', () => {
    render(<Harness />);
    const trigger = screen.getByText('open');
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Test dialog' });
    const first = screen.getByText('first');
    const last = screen.getByText('last');
    // Mock non-zero client rects so jsdom treats buttons as visible focusable elements.
    const rect = () => [new DOMRect(0, 0, 80, 32)] as unknown as DOMRectList;
    first.getClientRects = rect;
    last.getClientRects = rect;

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    // Wrap forward from last -> first
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(first);

    // Wrap backward from first -> last
    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Escape closes and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });
});

describe('Stacked Toast notifications', () => {
  it('stacks up to 3 notifications cleanly and dismisses individual items', () => {
    const onDismiss = vi.fn();
    render(
      <Toast
        message="Third"
        type="info"
        isVisible={true}
        onClose={() => {}}
        items={[
          { id: 1, message: 'First saved', type: 'success' },
          { id: 2, message: 'Second exported', type: 'info' },
          { id: 3, message: 'Third warning', type: 'warning' },
        ]}
        onDismissItem={onDismiss}
      />
    );

    expect(screen.getByText('First saved')).toBeInTheDocument();
    expect(screen.getByText('Second exported')).toBeInTheDocument();
    expect(screen.getByText('Third warning')).toBeInTheDocument();

    const dismissButtons = screen.getAllByRole('button', { name: 'Dismiss notification' });
    expect(dismissButtons).toHaveLength(3);
    fireEvent.click(dismissButtons[1]);
    expect(onDismiss).toHaveBeenCalledWith(2);
  });
});
