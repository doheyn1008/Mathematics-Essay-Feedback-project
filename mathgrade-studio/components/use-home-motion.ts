"use client";
import { useEffect, useRef } from "react";

/** Movement and line drawing only: every frame keeps the same black/white palette. */
export function useHomeMotion() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
    const proof = element.querySelector<HTMLElement>(".qed-example");
    let frame = 0;
    let disposed = false;
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    function update() {
      frame = 0;
      if (disposed) return;
      if (preference.matches) {
        element!.style.setProperty("--qed-scroll-progress", "0");
        element!.style.setProperty("--qed-proof-progress", "1");
        element!.style.setProperty("--qed-note-offset", "0px");
        return;
      }
      const distance = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const rect = proof?.getBoundingClientRect();
      element!.style.setProperty("--qed-scroll-progress", String(clamp(window.scrollY / distance)));
      if (rect) {
        const progress = clamp((window.innerHeight * .8 - rect.top) / Math.max(1, rect.height * .75));
        element!.style.setProperty("--qed-proof-progress", String(progress));
        element!.style.setProperty("--qed-note-offset", `${Math.round((1 - progress) * 18)}px`);
      }
    }
    function schedule() { if (!frame && !disposed) frame = requestAnimationFrame(update); }
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        if (preference.matches || !(entry.target instanceof HTMLElement) || !entry.target.animate) continue;
        const order = Number(entry.target.dataset.qedOrder || 0);
        const animation = entry.target.animate([
          { transform: "translate3d(0, 24px, 0)", clipPath: "inset(0 0 100% 0)" },
          { transform: "translate3d(0, 0, 0)", clipPath: "inset(0 0 0% 0)" },
        ], { duration: 760, delay: Math.min(order * 75, 300), easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" });
        animations.add(animation);
        animation.addEventListener("finish", () => animations.delete(animation), { once: true });
      }
    }, { threshold: .12, rootMargin: "0px 0px -24px 0px" });
    element.querySelectorAll("[data-qed-reveal]").forEach(target => observer?.observe(target));
    function preferenceChanged() {
      if (preference.matches) { for (const animation of animations) animation.cancel(); animations.clear(); }
      schedule();
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    preference.addEventListener("change", preferenceChanged);
    schedule();
    return () => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      for (const animation of animations) animation.cancel();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      preference.removeEventListener("change", preferenceChanged);
    };
  }, []);
  return root;
}
