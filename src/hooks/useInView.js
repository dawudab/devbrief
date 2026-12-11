import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Minimal IntersectionObserver hook for scroll reveals.
 * Returns `[ref, inView]`. With `once` / `triggerOnce` (default true) it stops observing after the first reveal.
 * Without IntersectionObserver, or with reduced motion, content is shown immediately.
 */
export function useInView({ threshold = 0.15, rootMargin = '0px 0px -8% 0px', triggerOnce, once = triggerOnce ?? true } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined' || prefersReducedMotion(),
  );

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    if (once && inView) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { threshold, rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold, rootMargin, once, inView]);

  return [ref, inView];
}

export { prefersReducedMotion };
