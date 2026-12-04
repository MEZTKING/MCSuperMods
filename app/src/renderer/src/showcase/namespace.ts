/**
 * The namespace every showcased example is built for (ADR 0118 D4). A leaf without `@msm/sim`:
 * the drawn stills (`drawn-still.ts`), which the first paint loads, take it from here, so the
 * simulation `clip.ts` imports stays out of the first paint (B867b); `clip.ts` re-exports it.
 */
export const SHOWCASE_NAMESPACE = 'showcase';
