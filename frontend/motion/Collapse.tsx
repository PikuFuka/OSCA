import React from 'react';
import { usePresence } from './usePresence';
import { DURATION } from './tokens';

interface CollapseProps extends React.HTMLAttributes<HTMLDivElement> {
  open: boolean;
  children: React.ReactNode;
}

/**
 * Expand/collapse a region with opacity + transform only. The height change
 * itself is instant (animating height forces layout on every frame); the
 * content fades/slides so the change still reads as continuous.
 */
export const Collapse: React.FC<CollapseProps> = ({ open, children, className = '', ...rest }) => {
  const { mounted, state } = usePresence(open, DURATION.fast);
  if (!mounted) return null;
  return (
    <div {...rest} className={`motion-collapse ${className}`} data-state={state}>
      {children}
    </div>
  );
};

export default Collapse;
