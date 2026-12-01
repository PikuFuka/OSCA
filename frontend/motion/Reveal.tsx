import React, { useLayoutEffect, useRef, useState } from 'react';
import { shouldAnimate } from './tokens';

interface RevealProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * One-time scroll reveal for below-the-fold sections on long pages.
 *
 * - Content already on screen at mount is never hidden (the route transition
 *   covers it), so nothing flickers on first paint.
 * - Hidden state is applied only once IntersectionObserver is armed; without
 *   it (or with reduced motion) content is simply visible.
 * - Opacity + transform only, so there is no layout shift.
 */
export const Reveal: React.FC<RevealProps> = ({ children, className = '', ...rest }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'pending' | 'shown'>('idle');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !shouldAnimate() || typeof IntersectionObserver === 'undefined') return;

    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    if (el.getBoundingClientRect().top < viewportHeight * 0.92) return;

    setPhase('pending');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPhase('shown');
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.04 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      {...rest}
      ref={ref}
      className={`motion-reveal ${className}`}
      data-reveal={phase === 'idle' ? undefined : phase}
    >
      {children}
    </div>
  );
};

export default Reveal;
