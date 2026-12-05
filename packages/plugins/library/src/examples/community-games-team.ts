/**
 * The examples of batch 3's game types Capture the flag and King of the hill (ADR 0132; ADR 0129
 * D2: an example for every starter), in the catalogue's order, built from their starters as
 * `community-games-sky.ts` does batch 2's: each is its type's starter with answers of its own,
 * without the pack element, and its id is the starter's, so the host's `exampleForStarter` finds
 * it. Each is mirrored as a project of its own under `examples/games/`. Both lower to plain data
 * pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { captureTheFlagBundle } from '../starters/games/capture-the-flag';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { kingOfTheHillBundle } from '../starters/games/king-of-the-hill';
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

/** The examples of Capture the flag and King of the hill, in the catalogue's order. */
export const communityGamesTeamExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'capture-the-flag',
    title: 'Banner Dash',
    description:
      'Capture the flag for two teams, Red and Blue: walk into the other base to take its banner, carry it home while your own is there, first to three captures wins, from the Capture the flag type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'capture the flag', 'teams', 'banner'],
    build: fromType(captureTheFlagBundle, { game_name: 'Banner Dash', teams: '2' }),
  }),
  defineExample({
    id: 'king-of-the-hill',
    title: 'High Ground',
    description:
      'King of the hill for Red and Blue: the only team on the hill in the middle scores a point a second, first to 100 wins, from the King of the hill type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'king of the hill', 'teams', 'hill'],
    build: fromType(kingOfTheHillBundle, { game_name: 'High Ground' }),
  }),
]);
