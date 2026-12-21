import { CircleQuestionMark } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";

export function CalculationHelp({ title, description }: { title: string; description: string }) {
  const id = useId();
  const icon = useRef<SVGSVGElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const anchor = icon.current;
    const tip = bubble.current;
    if (!open || !anchor || !tip) return;

    function position() {
      if (!anchor || !tip) return;
      const rect = anchor.getBoundingClientRect();
      const margin = 12;
      const gap = 10;
      const center = rect.left + rect.width / 2;
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      if (rect.bottom <= 0 || rect.top >= height || rect.right <= 0 || rect.left >= width) {
        tip.hidePopover();
        return;
      }

      const inset = 24;
      const extendRight = center <= width / 2;
      const available = (extendRight ? width - center : center) + inset - margin;
      tip.style.maxWidth = Math.min(width - 2 * margin, Math.max(240, available)) + "px";
      const preferredLeft = extendRight ? center - inset : center + inset - tip.offsetWidth;
      const left = Math.max(margin, Math.min(preferredLeft, width - tip.offsetWidth - margin));
      const below = height - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const flip = tip.scrollHeight > below && above > below;
      tip.style.maxHeight = Math.max(0, flip ? above : below) + "px";
      tip.style.left = left + "px";
      tip.style.top = (flip ? rect.top - gap - tip.offsetHeight : rect.bottom + gap) + "px";
      tip.style.setProperty("--pointer", Math.max(14, Math.min(center - left, tip.offsetWidth - 14)) + "px");
      tip.dataset.side = flip ? "above" : "below";
      tip.style.visibility = "visible";
    }

    position();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const offset = tip.dataset.side === "above" ? 4 : -4;
      tip.animate([
        { opacity: 0, transform: `translateY(${offset}px) scale(0.98)` },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ], { duration: 170, easing: "ease-out" });
    }
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      tip.style.visibility = "hidden";
    };
  }, [open]);

  return <>
    <button type="button" popoverTarget={id} aria-label={`Cómo se calcula: ${title}`}
      aria-describedby={open ? id : undefined}
      className="calculation-help-trigger relative z-10 inline-flex items-center shrink-0 cursor-pointer border-0 bg-transparent p-0 text-muted transition-colors hover:text-ink after:absolute after:-inset-3">
      <CircleQuestionMark ref={icon} size={16} aria-hidden />
    </button>
    <span ref={bubble} id={id} popover="auto" role="note"
      onToggle={event => setOpen(event.currentTarget.matches(":popover-open"))}
      className="invisible fixed inset-auto m-0 w-[21rem] overflow-visible rounded-2xl border-0 bg-surface p-0 text-left text-sm leading-relaxed font-normal text-ink
        drop-shadow-[0_4px_12px_rgb(20_35_52/0.14)]
        before:absolute before:left-[var(--pointer)] before:size-3 before:-translate-x-1/2 before:rotate-45 before:rounded-[3px] before:bg-surface
        data-[side=below]:before:-top-1.5 data-[side=below]:origin-[var(--pointer)_top]
        data-[side=above]:before:-bottom-1.5 data-[side=above]:origin-[var(--pointer)_bottom]">
      <span className="block max-h-[inherit] overflow-y-auto overscroll-contain px-4 py-3">{description}</span>
    </span>
  </>;
}
