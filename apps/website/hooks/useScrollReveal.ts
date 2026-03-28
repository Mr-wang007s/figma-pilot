import { useEffect, type RefObject } from 'react';

export function useScrollReveal(
  ref: RefObject<HTMLElement | null>,
  options?: { threshold?: number },
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-revealed', 'true');
          observer.unobserve(entry.target);
        }
      },
      { threshold: options?.threshold ?? 0.15 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, options?.threshold]);
}
