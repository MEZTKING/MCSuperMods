/**
 * One live clip on all of Home (ADR 0118 D6's rule, ADR 0129 D5): Home's gallery holds three
 * places that can play a clip, Featured (the Showcase), the gallery's own cards and the **More
 * ideas** row, each choosing its own card by the Showcase's policy (`chooseLiveClip`). Each
 * reports what it wants to play here, and only the owner plays:
 *
 * - a card the user asked for (under the pointer, with keyboard focus, or its play button
 *   pressed) wins over a card that plays by itself (Featured's first card in view);
 * - between two such asks, the newer one wins (a card hovered after another was focused);
 * - the hero's stage (ADR 0143 D6, B1059) is the lowest of the spots that play by themselves on
 *   purpose: any card the user asks for takes the clip from it, and the stage then shows that
 *   clip's still. Featured's card that would play only for being in view yields to the stage,
 *   since the stage plays the same Featured clips; scrolled away, the stage claims nothing and
 *   Featured plays as before.
 *
 * The gallery makes one {@link HomeLive} and hands it down through {@link HomeLiveContext};
 * outside it (New project, the Examples gallery) a place always plays its own choice. The stage
 * sits above the gallery, outside its context: it joins the shared choice that is in use now
 * ({@link useActiveHomeLive}: the newest one something subscribed to).
 *
 * @packageDocumentation
 */

import { createContext, useContext, useEffect, useId, useSyncExternalStore } from 'react';

/** What a place wants to play: a card id, and whether the user asked for it. */
export interface HomeLiveClaim {
  readonly id: string;
  /**
   * `user`: hovered, focused or its play button pressed; `stage`: the hero's stage playing by
   * itself; `self`: by itself in view.
   */
  readonly by: 'user' | 'stage' | 'self';
}

/** A claim with when it was made (a counter, newer is larger). */
export interface DatedClaim extends HomeLiveClaim {
  readonly at: number;
}

/** How strong each kind of claim is: the user's ask over the stage over a card in view. */
const RANK: Readonly<Record<HomeLiveClaim['by'], number>> = { user: 2, stage: 1, self: 0 };

/** The place that may play, from every place's claim: pure. */
export function homeLiveOwner(claims: ReadonlyMap<string, DatedClaim>): string | null {
  let best: [string, DatedClaim] | null = null;
  for (const entry of claims) {
    const [, claim] = entry;
    if (best === null) {
      best = entry;
      continue;
    }
    const [, held] = best;
    const rank = (one: DatedClaim): number => RANK[one.by];
    if (rank(claim) > rank(held) || (rank(claim) === rank(held) && claim.at > held.at)) {
      best = entry;
    }
  }
  return best === null ? null : best[0];
}

/** The shared choice of Home's places. */
export interface HomeLive {
  /** Says what `place` wants to play now (`null`: nothing). */
  report(place: string, claim: HomeLiveClaim | null): void;
  /** The place that may play, or `null`. */
  owner(): string | null;
  subscribe(listener: () => void): () => void;
}

/** A new shared choice. */
export function createHomeLive(): HomeLive {
  const claims = new Map<string, DatedClaim>();
  const listeners = new Set<() => void>();
  let counter = 0;
  let owner: string | null = null;
  const made: HomeLive = {
    report(place, claim) {
      const held = claims.get(place);
      if (claim === null) {
        if (held === undefined) return;
        claims.delete(place);
      } else {
        if (held !== undefined && held.id === claim.id && held.by === claim.by) return;
        counter += 1;
        claims.set(place, { ...claim, at: counter });
      }
      const next = homeLiveOwner(claims);
      if (next === owner) return;
      owner = next;
      for (const listener of [...listeners]) listener();
    },
    owner: () => owner,
    subscribe(listener) {
      listeners.add(listener);
      setActive(made);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && active === made) setActive(null);
      };
    },
  };
  return made;
}

/** The shared choice something subscribed to last (Home's gallery's), or `null`. */
let active: HomeLive | null = null;
const activeListeners = new Set<() => void>();

function setActive(next: HomeLive | null): void {
  if (active === next) return;
  active = next;
  for (const listener of [...activeListeners]) listener();
}

function subscribeActive(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => activeListeners.delete(listener);
}

const activeNow = (): HomeLive | null => active;

/**
 * The shared choice in use now (Home's gallery's, once it has mounted), for a place outside the
 * gallery's context (the hero's stage); `null` while there is none.
 */
export function useActiveHomeLive(): HomeLive | null {
  return useSyncExternalStore(subscribeActive, activeNow, activeNow);
}

/** Home's shared choice, for the places inside the gallery. */
export const HomeLiveContext = createContext<HomeLive | null>(null);

const noSubscribe = (): (() => void) => () => {};
const noOwner = (): null => null;

/**
 * Reports `claim` for this place (to `live`, else the nearest {@link HomeLiveContext}) and says
 * whether it may play it: always where there is no shared choice.
 */
export function useHomeLive(claim: HomeLiveClaim | null, live?: HomeLive | null): boolean {
  const place = useId();
  const fromContext = useContext(HomeLiveContext);
  const shared = live ?? fromContext;
  const owner = useSyncExternalStore(
    shared?.subscribe ?? noSubscribe,
    shared?.owner ?? noOwner,
    shared?.owner ?? noOwner,
  );
  const id = claim?.id ?? null;
  const by = claim?.by ?? null;
  useEffect(() => {
    if (shared === null) return;
    shared.report(place, id === null || by === null ? null : { id, by });
  }, [shared, place, id, by]);
  useEffect(() => {
    if (shared === null) return;
    return () => shared.report(place, null);
  }, [shared, place]);
  if (shared === null || claim === null) return true;
  // Until the report lands (one render), a place plays only when no one else owns the clip.
  return owner === null || owner === place;
}
