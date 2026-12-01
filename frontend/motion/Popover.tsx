import React from 'react';
import { usePresence } from './usePresence';
import { DURATION } from './tokens';

export interface PopoverProps extends React.HTMLAttributes<HTMLDivElement> {
  open: boolean;
  origin?: string;
  children: React.ReactNode;
}

/**
 * Animated dropdown / command-palette surface with enter AND exit transitions
 * driven by `usePresence` (`opacity` + `transform` only).
 */
export const Popover: React.FC<PopoverProps> = ({
  open,
  origin = 'top right',
  className = '',
  style,
  children,
  ...rest
}) => {
  const { mounted, state } = usePresence(open, DURATION.fast);
  if (!mounted) return null;

  return (
    <div
      {...rest}
      data-state={state}
      style={{ '--motion-origin': origin, ...style } as React.CSSProperties}
      className={`motion-popover ${className}`}
    >
      {children}
    </div>
  );
};

export default Popover;
