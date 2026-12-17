/**
 * Motion that follows the computer's reduced-motion setting (ADR 0143 D12). The stylesheet's
 * reduced-motion block turns CSS motion off, but a script's smooth `scrollIntoView` is not CSS,
 * so it asks here instead.
 *
 * @packageDocumentation
 */

/** Whether the computer asks for reduced motion. */
export function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** How a script scrolls: smoothly, or at once where the computer asks for reduced motion. */
export function scrollBehaviour(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}
