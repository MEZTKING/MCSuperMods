/**
 * The examples of the Game and map Studio's game types (ADR 0132; ADR 0129 D2: an example for
 * every starter), one per type, in the catalogue's order. Each is its type's starter with answers
 * of its own, without the pack element (an example is copied into a project that has one), and
 * its id is the starter's, so the host's `exampleForStarter` finds it. Each is mirrored as a
 * project of its own under `examples/games/`. All four lower to plain data pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { bedWarsBundle } from '../starters/games/bed-wars';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { lifestealBundle } from '../starters/games/lifesteal';
import { manhuntBundle } from '../starters/games/manhunt';
import { spleefBundle } from '../starters/games/spleef';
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

/** The game types' examples, in the catalogue's order. */
export const communityGameExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'lifesteal',
    title: 'Heart Thieves',
    description:
      'A Lifesteal game in rounds: 10 hearts each and up to 20, a heart taken with every kill, the Heart and the Revive beacon to craft, and a world border, from the Lifesteal type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'lifesteal', 'hearts'],
    build: fromType(lifestealBundle, { game_name: 'Heart Thieves' }),
  }),
  defineExample({
    id: 'manhunt',
    title: 'Dragon Run',
    description:
      'A hunt in your own survival world: one runner who must kill the dragon, hunters with a Tracker compass and a 30 second head start, from the Manhunt type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'manhunt', 'hunt'],
    build: fromType(manhuntBundle, { game_name: 'Dragon Run' }),
  }),
  defineExample({
    id: 'bed-wars',
    title: 'Two Beds',
    description:
      'Red against Blue on two islands round a middle island: guard your bed, buy gear with iron and gold, break the other bed, from the Bed Wars-style type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'bed wars', 'teams'],
    build: fromType(bedWarsBundle, { game_name: 'Two Beds', teams: '2' }),
  }),
  defineExample({
    id: 'spleef',
    title: 'Snow Pit',
    description:
      'Spleef on a small 16 by 16 snow floor over a pit of water: break the snow under the others, last one up wins, from the Spleef type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'spleef', 'minigame'],
    build: fromType(spleefBundle, { game_name: 'Snow Pit', size: 'small' }),
  }),
]);
