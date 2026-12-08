'use client';

import { useEffect, useRef, useState } from 'react';

/** Track page vertical scroll progress (0..1) for reading bars and sticky headers. */
export function useScrollProgress() {
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const y = window.scrollY;
      setScrolled(y > 24);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 120 ? Math.min(1, Math.max(0, y / max)) : 0);
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return { progress, scrolled };
}

/** Observe child plates inside a container and mark them visible as they enter the viewport. */
export function usePlateReveal<T extends HTMLElement>(depsKey: string) {
  const containerRef = useRef<T>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!nodes.length) return;

    const reduced =
      document.documentElement.dataset.motion === 'reduced' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined';

    if (reduced) {
      nodes.forEach(node => { node.dataset.reveal = 'shown'; });
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.reveal = 'shown';
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );

    nodes.forEach(node => {
      if (node.getBoundingClientRect().top < window.innerHeight * 0.96) {
        node.dataset.reveal = 'shown';
      } else {
        observer.observe(node);
      }
    });

    return () => observer.disconnect();
  }, [depsKey]);

  return containerRef;
}

/** Preload an image URL quietly in the background to prevent frame flicker. */
export function preloadImage(src?: string) {
  if (!src || typeof window === 'undefined') return;
  const img = new window.Image();
  img.decoding = 'async';
  img.src = src;
}
