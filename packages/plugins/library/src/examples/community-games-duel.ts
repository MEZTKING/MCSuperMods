/**
 * The examples of batch 3's Duels (ADR 0132; ADR 0129 D2: an example for every starter), in the
 * catalogue's order, built from their starters as `community-games.ts` does batch 1's: the
 * type's starter with answers of its own, without the pack element, and its id is the starter's,
 * so the host's `exampleForStarter` finds it. It is mirrored as a project of its own under
 * `examples/games/`, and lowers to plain data pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { duelsBundle } from '../starters/games/duels';
import { defineExample } from './define';
import { GAMES_CATEGORY } from './games';

/** A game type's bundle with `values`, without its pack element. */
function fromType(
  build: (context: BundleContext) => ContentBundle,
  values: Readonly<Record<string, Json>>,
): (context: BundleContext) => ContentBundle {
  return (context) => {
    const bundle = build({ ...context, values: { ...values } });
    return {
      elements: bundle.elements.filter((entry) => entry.kind !== KINDS.pack),
      assets: bundle.assets,
    };
  };
}

/** The examples of Duels. */
export const communityGamesDuelExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'duels',
    title: 'Iron Pit',
    description:
      'Duels for two: pick a sword, a bow or an axe before each round, fight one on one in a walled pit watched from a balcony, the arena put back between rounds, best of three, from the Duels type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'duels', 'one on one'],
    build: fromType(duelsBundle, { game_name: 'Iron Pit' }),
  }),
]);
