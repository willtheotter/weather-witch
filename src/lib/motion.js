// Scrolling and other script-driven motion should respect the system's
// "reduce motion" setting (CSS can't reach scrollIntoView's behavior).
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');
