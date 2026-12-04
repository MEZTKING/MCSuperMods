/**
 * The examples of batch 2's game types Hide and seek and Build battle (ADR 0132; ADR 0129 D2: an
 * example for every starter), in the catalogue's order, built from their starters as
 * `community-games.ts` does batch 1's: each is its type's starter with answers of its own, without
 * the pack element, and its id is the starter's, so the host's `exampleForStarter` finds it. Each
 * is mirrored as a project of its own under `examples/games/`. Both lower to plain data pack
 * files (B748).
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { buildBattleBundle } from '../starters/games/build-battle';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { hideAndSeekBundle } from '../starters/games/hide-and-seek';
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

/** The examples of Hide and seek and Build battle, in the catalogue's order. */
export const communityGamesHiddenExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'hide-and-seek',
    title: 'Bush Village',
    description:
      'Hide and seek in a walled village: hiders disguised as bushes of leaves, a seeker held blind for 30 seconds, and every hider found seeking too, from the Hide and seek type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'hide and seek', 'disguise'],
    build: fromType(hideAndSeekBundle, { game_name: 'Bush Village' }),
  }),
  defineExample({
    id: 'build-battle',
    title: 'Theme Builders',
    description:
      'A build battle on sixteen walled plots: a theme picked at random, five minutes to build, then a vote from 1 to 5 on each plot, from the Build battle type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'build battle', 'vote'],
    build: fromType(buildBattleBundle, { game_name: 'Theme Builders' }),
  }),
]);
