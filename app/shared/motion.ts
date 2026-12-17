/** Motion tokens (Emil Kowalski / animations.dev): purposeful, fast, interruptible. */
export const duration = { fast: 0.12, standard: 0.18, medium: 0.24, large: 0.32 } as const;
export const easeOut = [0.23, 1, 0.32, 1] as const;
export const easeDrawer = [0.32, 0.72, 0, 1] as const;
export const spring = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;
export const press = { whileHover: { scale: 1.015 }, whileTap: { scale: 0.975 } } as const;

/** Small-group stagger: non-uniform, short, never blocks input. */
export const stagger = (index: number) => ({ delay: [0, 0.04, 0.07, 0.1, 0.12, 0.14][Math.min(index, 5)] });

export const rise = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.medium, ease: easeOut },
} as const;
