/**
 * The ids a game's round engine and a kit write (B724), for `gamesGeneratedIds` (the app's
 * registry view and the mcfunction checker). The round engine's files depend on the game's data
 * in many small ways, so rather than repeat its choices this lowers the game once with a stand-in
 * target whose folders are the data pack's own names and whose forms keep only what names an id:
 * `tag <entities> add <tag>` and `scoreboard objectives add`, every other form giving back the
 * command it runs (`[command]`) or nothing. The ids are read from the files' paths and those
 * lines, as the test reads the real lowering's. The mechanics' own ids are read from their names
 * (`MECHANIC_IDS`).
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';
import { lowerKit } from '../kit';
import { GAMES_FUNCTION_ROOT, splitId } from '../shared-functions';
import { lobbyFiles } from './lobby';
import { borderGeneratedIds } from './mechanics/border';
import { checkpointsGeneratedIds } from './mechanics/checkpoints';
import { disguiseGeneratedIds } from './mechanics/disguise';
import { eliminationGeneratedIds } from './mechanics/elimination';
import { fallOutGeneratedIds } from './mechanics/fall-out';
import { flagGeneratedIds } from './mechanics/flag';
import { floorGeneratedIds } from './mechanics/floor';
import { generatorsGeneratedIds } from './mechanics/generators';
import { graceGeneratedIds } from './mechanics/grace';
import { headStartGeneratedIds } from './mechanics/head-start';
import { healingGeneratedIds } from './mechanics/healing';
import { heartsGeneratedIds } from './mechanics/hearts';
import { hillGeneratedIds } from './mechanics/hill';
import type { MechanicIds } from './mechanics/kill-pair';
import { kitChoiceGeneratedIds } from './mechanics/kit-choice';
import { kitOnGeneratedIds } from './mechanics/kit-on';
import { lootRefillGeneratedIds } from './mechanics/loot-refill';
import { minesGeneratedIds } from './mechanics/mines';
import { ownIslandsGeneratedIds } from './mechanics/own-islands';
import { plotsGeneratedIds } from './mechanics/plots';
import { ranksGeneratedIds } from './mechanics/ranks';
import { secretRolesGeneratedIds } from './mechanics/secret-roles';
import { sellingGeneratedIds } from './mechanics/selling';
import { seriesGeneratedIds } from './mechanics/series';
import { shopGeneratedIds } from './mechanics/shop';
import { startSpotsGeneratedIds } from './mechanics/start-spots';
import { teamBaseGeneratedIds } from './mechanics/team-base';
import { themesGeneratedIds } from './mechanics/themes';
import { trackerGeneratedIds } from './mechanics/tracker';
import { vanishingFloorGeneratedIds } from './mechanics/vanishing-floor';
import { votingGeneratedIds } from './mechanics/voting';
import { readGame } from './names';
import { rolesFiles } from './roles';
import { roundFiles } from './round';

/** The forms the stand-in target keeps whole: the lines an id category is read from. */
const KEPT_FORMS: Readonly<Record<string, string>> = Object.freeze({
  tag_add: 'tag <entities> add <tag>',
  objective_add: 'scoreboard objectives add <objective> <criterion>',
});

/** A stand-in target that lowers a game's structure without any version's facts. */
const STAND_IN: TargetFacts = {
  id: 'msm-generated-ids',
  folders: { data: { function: 'function', tags: 'tags' } },
  commands: {
    forms: new Proxy({} as Record<string, string>, {
      get: (_forms, name) =>
        typeof name === 'string' ? (KEPT_FORMS[name] ?? '[command]') : undefined,
    }),
  },
} as unknown as TargetFacts;

type Add = (category: string, ...ids: string[]) => void;

/** Adds the ids `files` define (functions, function tags) and make (objectives, entity tags). */
function addIdsOf(files: readonly OutputFile[], add: Add): void {
  for (const file of files) {
    const fn = /^data\/([^/]+)\/function\/(.+)\.mcfunction$/.exec(file.path);
    if (fn !== null) add('function', `${fn[1]}:${fn[2]}`);
    const tag = /^data\/([^/]+)\/tags\/function\/(.+)\.json$/.exec(file.path);
    if (tag !== null) add('tag/function', `${tag[1]}:${tag[2]}`);
    if (!(file.contents instanceof Uint8Array)) continue;
    for (const line of new TextDecoder().decode(file.contents).split('\n')) {
      for (const m of line.matchAll(/scoreboard objectives add (\S+)/g))
        add('objective', m[1] as string);
      for (const m of line.matchAll(/tag @s add (\S+)/g)) add('tag', m[1] as string);
    }
  }
}

/**
 * The ids each mechanic writes, from the mechanic and the game alone (B725: hearts with its kill
 * pair, tracker, head start; B726: the other eight; read from their names, not lowered with the
 * stand-in target).
 */
const MECHANIC_IDS: Readonly<Record<string, MechanicIds>> = Object.freeze({
  hearts: heartsGeneratedIds,
  tracker: trackerGeneratedIds,
  head_start: headStartGeneratedIds,
  // B726: elimination, falling out, the floor, team bases, generators, shops, the border, kits.
  elimination: eliminationGeneratedIds,
  fall_out: fallOutGeneratedIds,
  floor: floorGeneratedIds,
  team_base: teamBaseGeneratedIds,
  generators: generatorsGeneratedIds,
  shop: shopGeneratedIds,
  border: borderGeneratedIds,
  kit_on: kitOnGeneratedIds,
  // B746: start spots, loot refills, a safe start, healing.
  start_spots: startSpotsGeneratedIds,
  loot_refill: lootRefillGeneratedIds,
  grace: graceGeneratedIds,
  healing: healingGeneratedIds,
  // B748: disguises, plots, themes, voting.
  disguise: disguiseGeneratedIds,
  plots: plotsGeneratedIds,
  themes: themesGeneratedIds,
  voting: votingGeneratedIds,
  // B747: the floor that disappears, checkpoints, secret roles.
  vanishing_floor: vanishingFloorGeneratedIds,
  checkpoints: checkpointsGeneratedIds,
  secret_roles: secretRolesGeneratedIds,
  // Batch 3 (B881's stubs, filled by B884, B885, B887 and B888).
  flag: flagGeneratedIds,
  hill: hillGeneratedIds,
  series: seriesGeneratedIds,
  kit_choice: kitChoiceGeneratedIds,
  mines: minesGeneratedIds,
  selling: sellingGeneratedIds,
  ranks: ranksGeneratedIds,
  own_islands: ownIslandsGeneratedIds,
});

/** Adds the ids a game's round, lobby, roles and mechanics write. */
export function addGameGeneratedIds(element: Element, add: Add): void {
  const context = { element, namespace: splitId(element.id).namespace, target: STAND_IN };
  addIdsOf([...roundFiles(context), ...lobbyFiles(context), ...rolesFiles(context)], add);
  for (const mechanic of readGame(element).mechanics) {
    const ids = typeof mechanic.type === 'string' ? MECHANIC_IDS[mechanic.type] : undefined;
    if (ids === undefined) continue;
    for (const [category, list] of Object.entries(ids(mechanic, element))) add(category, ...list);
  }
}

/** Adds the id of a kit's `give` function. */
export function addKitGeneratedIds(element: Element, add: Add): void {
  const { namespace, path } = splitId(element.id);
  add('function', `${namespace}:${GAMES_FUNCTION_ROOT}/kit/${path}/give`);
  // The kit's lines name no id of their own; lowering checks the element can be lowered.
  lowerKit(element, STAND_IN);
}
