import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Clock, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { Popover } from '../motion';
import { ThemePreference, formatHourLabel } from '../theme/theme';

export interface ThemeToggleProps {
  /** 'dropdown' renders a compact trigger + menu (with Auto schedule controls); 'segmented' renders an inline radio bar. */
  variant?: 'dropdown' | 'segmented';
  /** Horizontal alignment of the dropdown menu relative to the trigger. */
  align?: 'left' | 'right';
  /** Show the current mode label next to the icon in dropdown mode. */
  showLabel?: boolean;
  /** Visual geometry for dropdown trigger: standard rounded square or embedded pill button. */
  shape?: 'default' | 'pill';
  className?: string;
}

interface ThemeOption {
  value: ThemePreference;
  label: string;
  description: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  { value: 'light', label: 'Light', description: 'Always bright', Icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Easy on the eyes', Icon: Moon },
  { value: 'system', label: 'System', description: 'Match device', Icon: Monitor },
  { value: 'auto', label: 'Auto', description: 'Scheduled hours', Icon: Clock },
];

const HOURS = Array.from({ length: 24 }, (_, h) => h);

const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'dropdown',
  align = 'right',
  showLabel = false,
  shape = 'default',
  className = '',
}) => {
  const { preference, resolvedTheme, schedule, setPreference, setSchedule } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const startHourId = useId();
  const endHourId = useId();

  // Close dropdown on outside click or Escape key.
  useEffect(() => {
    if (!open || variant !== 'dropdown') return;

    const handleMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, variant]);

  // Move keyboard focus to the active menu item when opened.
  useEffect(() => {
    if (!open || variant !== 'dropdown') return;
    const activeIndex = Math.max(
      0,
      THEME_OPTIONS.findIndex((o) => o.value === preference)
    );
    const id = window.requestAnimationFrame(() => {
      optionRefs.current[activeIndex]?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, preference, variant]);

  const activeOption = THEME_OPTIONS.find((o) => o.value === preference) ?? THEME_OPTIONS[2];
  const ActiveIcon =
    preference === 'light'
      ? Sun
      : preference === 'dark'
      ? Moon
      : preference === 'auto'
      ? Clock
      : resolvedTheme === 'dark'
      ? Moon
      : Sun;

  const handleMenuKeyDown = (event: React.KeyboardEvent, index: number) => {
    const count = THEME_OPTIONS.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      optionRefs.current[(index + 1) % count]?.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      optionRefs.current[(index - 1 + count) % count]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      optionRefs.current[count - 1]?.focus();
    }
  };

  if (variant === 'segmented') {
    return (
      <div
        role="radiogroup"
        aria-label="Theme preference"
        className={`inline-flex items-center p-1 rounded-xl bg-slate-100 border border-line gap-0.5 ${className}`}
      >
        {THEME_OPTIONS.map((option, index) => {
          const isSelected = preference === option.value;
          const Icon = option.Icon;
          return (
            <button
              key={option.value}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setPreference(option.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  const next = THEME_OPTIONS[(index + 1) % THEME_OPTIONS.length];
                  setPreference(next.value);
                  optionRefs.current[(index + 1) % THEME_OPTIONS.length]?.focus();
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const prevIdx = (index - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
                  setPreference(THEME_OPTIONS[prevIdx].value);
                  optionRefs.current[prevIdx]?.focus();
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                isSelected
                  ? 'bg-surface-elevated text-fg shadow-sm ring-1 ring-line'
                  : 'text-muted hover:text-fg'
              }`}
            >
              <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Theme: ${activeOption.label} (${resolvedTheme} active). Change color theme`}
        title={`Theme: ${activeOption.label} (${resolvedTheme})`}
        className={`inline-flex items-center justify-center gap-2 transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          shape === 'pill'
            ? `${showLabel ? 'h-9 px-3 text-[13px] font-semibold' : 'h-9 w-9'} rounded-full ${
                open
                  ? 'bg-systemBlue/10 text-primary'
                  : 'bg-transparent text-muted hover:text-fg hover:bg-slate-100/90 dark:hover:bg-surface-elevated'
              }`
            : `rounded-xl border ${
                showLabel ? 'h-9 px-3 text-[13px] font-semibold' : 'h-10 w-10'
              } ${
                open
                  ? 'bg-primary/10 border-primary/30 text-primary'
                  : 'bg-surface border-line text-muted hover:text-fg hover:bg-slate-50'
              }`
        }`}
      >
        <ActiveIcon size={shape === 'pill' ? 16.5 : 17} strokeWidth={2.2} aria-hidden="true" />
        {showLabel && <span>{activeOption.label}</span>}
      </button>

      <Popover
        open={open}
        origin={align === 'right' ? 'top right' : 'top left'}
        className={`absolute ${
          align === 'right' ? 'right-0' : 'left-0'
        } top-full mt-2.5 w-60 rounded-2xl bg-surface border border-line shadow-xl shadow-slate-900/10 py-1.5 z-50`}
      >
        <div className="px-3.5 py-2 border-b border-line/70 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
            Appearance
          </span>
          <span className="text-[11px] font-semibold text-primary capitalize">
            {resolvedTheme} active
          </span>
        </div>

        <div id={menuId} role="menu" aria-label="Theme options" className="py-1 px-1.5 space-y-0.5">
          {THEME_OPTIONS.map((option, index) => {
            const isSelected = preference === option.value;
            const Icon = option.Icon;
            const subtitle =
              option.value === 'auto'
                ? `${formatHourLabel(schedule.darkStartHour)} – ${formatHourLabel(schedule.darkEndHour)}`
                : option.description;

            return (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setPreference(option.value);
                  if (option.value !== 'auto') {
                    setOpen(false);
                    triggerRef.current?.focus();
                  }
                }}
                onKeyDown={(e) => handleMenuKeyDown(e, index)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                  isSelected
                    ? 'bg-primary/10 text-primary'
                    : 'text-fg hover:bg-slate-50'
                }`}
              >
                <span
                  className={`h-7 w-7 rounded-lg grid place-items-center shrink-0 ${
                    isSelected ? 'bg-primary/15 text-primary' : 'bg-slate-100 text-muted'
                  }`}
                >
                  <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold leading-tight">
                    {option.label}
                  </span>
                  <span className="block text-[11px] font-medium text-muted leading-tight mt-0.5 truncate">
                    {subtitle}
                  </span>
                </span>
                {isSelected && <Check size={15} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {preference === 'auto' && (
          <div className="mx-2 mt-1 mb-1 p-2.5 rounded-xl bg-slate-50 border border-line/80 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Dark schedule (local time)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor={startHourId} className="block">
                <span className="block text-[11px] font-medium text-muted mb-1">Dark from</span>
                <select
                  id={startHourId}
                  value={schedule.darkStartHour}
                  onChange={(e) =>
                    setSchedule({ ...schedule, darkStartHour: Number(e.target.value) })
                  }
                  className="w-full h-8 px-2 rounded-lg bg-surface border border-line text-[12px] font-semibold text-fg focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor={endHourId} className="block">
                <span className="block text-[11px] font-medium text-muted mb-1">Light at</span>
                <select
                  id={endHourId}
                  value={schedule.darkEndHour}
                  onChange={(e) =>
                    setSchedule({ ...schedule, darkEndHour: Number(e.target.value) })
                  }
                  className="w-full h-8 px-2 rounded-lg bg-surface border border-line text-[12px] font-semibold text-fg focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </Popover>
    </div>
  );
};

export default ThemeToggle;
