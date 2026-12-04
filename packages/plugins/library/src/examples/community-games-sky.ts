/**
 * The examples of batch 2's game types Sky battles, Survival games and UHC (ADR 0132; ADR 0129
 * D2: an example for every starter), in the catalogue's order, built from their starters as
 * `community-games.ts` does batch 1's: each is its type's starter with answers of its own,
 * without the pack element, and its id is the starter's, so the host's `exampleForStarter` finds
 * it. Each is mirrored as a project of its own under `examples/games/`. All three lower to plain
 * data pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { skyBattlesBundle } from '../starters/games/sky-battles';
import { survivalGamesBundle } from '../starters/games/survival-games';
import { uhcBundle } from '../starters/games/uhc';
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

/** The examples of Sky battles, Survival games and UHC, in the catalogue's order. */
export const communityGamesSkyExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'sky-battles',
    title: 'Cloud Brawl',
    description:
      'Sky battles for four: an island and a chest each round a middle island of better loot, a border that shrinks two minutes in, last one standing wins, from the Sky battles type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'sky battles', 'islands'],
    build: fromType(skyBattlesBundle, { game_name: 'Cloud Brawl', size: 'small' }),
  }),
  defineExample({
    id: 'survival-games',
    title: 'Harvest Ring',
    description:
      'Survival games for eight: start round a centre of chests, a 30 second safe start, chests filled again every two minutes and a border that closes in, from the Survival games type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'survival games', 'loot'],
    build: fromType(survivalGamesBundle, { game_name: 'Harvest Ring', size: 'small' }),
  }),
  defineExample({
    id: 'uhc',
    title: 'Last Apple',
    description:
      'UHC in your own survival world: no natural healing, health under names, two golden apples each and a border 1,000 blocks across that closes to 50, from the UHC type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'uhc', 'hardcore'],
    build: fromType(uhcBundle, { game_name: 'Last Apple' }),
  }),
]);
