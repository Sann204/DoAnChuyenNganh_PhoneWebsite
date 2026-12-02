"use client";

import { useEffect, useRef, useState, type SetStateAction } from "react";

export function useAutoCarousel(
  count: number, index: number, setIndex: (value: SetStateAction<number>) => void,
  intervalMs: number, suspended = false,
) {
  const root = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(true);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(media.matches);
    const updateVisibility = () => setVisible(!document.hidden);
    updateMotion();
    updateVisibility();
    media.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      media.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (count < 2 || !root.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting && entry.intersectionRatio >= 0.15);
      if (!entry.isIntersecting) setHovered(false);
    }, { threshold: 0.15 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [count]);

  const playing = choice ?? !reducedMotion;
  const rotating = count > 1 && playing && visible && inView && !hovered && !focused && !suspended;
  useEffect(() => {
    if (!rotating) return;
    const timeout = window.setTimeout(() => setIndex((position) => (position + 1) % count), intervalMs);
    return () => window.clearTimeout(timeout);
  }, [count, index, intervalMs, rotating, setIndex]);

  return {
    playing,
    rotating,
    toggle: () => setChoice(!playing),
    props: {
      ref: (node: HTMLElement | null) => { root.current = node; },
      onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
        if (event.pointerType === "mouse") setHovered(true);
      },
      onPointerLeave: () => setHovered(false),
      onFocus: (event: React.FocusEvent<HTMLElement>) => {
        setFocused(!event.target.closest("[data-rotation-control]"));
      },
      onBlur: (event: React.FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      },
    },
  };
}
