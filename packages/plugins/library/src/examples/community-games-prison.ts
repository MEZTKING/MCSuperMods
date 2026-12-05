/**
 * The example of batch 3's Prison (ADR 0132; ADR 0129 D2: an example for every starter), built
 * from its starter as `community-games-run.ts` does batch 2's: the starter with answers of its
 * own, without the pack element, and its id is the starter's, so the host's `exampleForStarter`
 * finds it. It is mirrored as a project of its own under `examples/games/`. It lowers to plain
 * data pack files.
 */
import type { BundleContext, ContentBundle, ExampleProject, Json } from '@msm/plugin-api';
import { KINDS } from '../content/bundle';
import { GAME_TYPE_KINDS } from '../starters/games/common';
import { prisonBundle } from '../starters/games/prison';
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

/** The example of Prison. */
export const communityGamesPrisonExamples: readonly ExampleProject[] = Object.freeze([
  defineExample({
    id: 'prison',
    title: 'Stone Yard',
    description:
      'A Prison yard high in the air: mine in three pits that fill up again, sell on the emerald pad, and buy ranks A, B, C and Free, each opening the next mine with a better pickaxe, until you are free, from the Prison type.',
    kind: GAME_TYPE_KINDS.game,
    category: GAMES_CATEGORY,
    tags: ['game', 'prison', 'economy'],
    build: fromType(prisonBundle, { game_name: 'Stone Yard', use_mod: false }),
  }),
]);
