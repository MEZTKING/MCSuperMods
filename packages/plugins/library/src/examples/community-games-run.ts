/**
 * The examples of batch 2's game types TNT run, Parkour and Murder mystery (ADR 0132; ADR 0129
 * D2: an example for every starter), in the catalogue's order, built from their starters as
 * `community-games.ts` does batch 1's: each is its type's starter with answers of its own,
 * without the pack element, and its id is the starter's, so the host's `exampleForStarter` finds
 * it. Each is mirrored as a project of its own under `examples/games/`. All three lower to plain
 * data pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { murderMysteryBundle } from '../starters/games/murder-mystery';
import { parkourBundle } from '../starters/games/parkour';
import { tntRunBundle } from '../starters/games/tnt-run';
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

/** The examples of TNT run, Parkour and Murder mystery, in the catalogue's order. */
export const communityGamesRunExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'tnt-run',
    title: 'Fuse Floor',
    description:
      'TNT run on two floors of TNT high in the air: every block you step on turns red and is gone a moment later, the water below puts you out, and the last one up wins, from the TNT run type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'tnt run', 'minigame'],
    build: fromType(tntRunBundle, { game_name: 'Fuse Floor', floors: 'two' }),
  }),
  defineExample({
    id: 'parkour',
    title: 'Cloud Steps',
    description:
      'A parkour race over three checkpoints to an emerald finish: fall and you are back at your last checkpoint, the first to the finish wins and each runner’s best time is on the board, from the Parkour type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'parkour', 'course'],
    build: fromType(parkourBundle, { game_name: 'Cloud Steps', way: 'race' }),
  }),
  defineExample({
    id: 'murder-mystery',
    title: 'Midnight Manor',
    description:
      'Murder mystery in a house of sixteen rooms: a secret murderer with a knife, a detective with a bow, and innocents who win if they last five minutes, with nothing on the screen giving a role away, from the Murder mystery type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'murder mystery', 'party'],
    build: fromType(murderMysteryBundle, { game_name: 'Midnight Manor' }),
  }),
]);
