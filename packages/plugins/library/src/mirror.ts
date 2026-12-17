/**
 * The `examples/` mirror (B757): which folder of the repository's `examples/` holds which
 * library entries. It is the one copy of that mapping: `packages/exporters/test/library.test.ts`
 * writes and checks the mirror from it, and `tools/community-repo/examples.ts` describes each
 * folder with it, so a new example cannot be known to one and missed by the other.
 *
 * @packageDocumentation
 */

import type { ExampleProject, ProjectStarter } from '@msm/plugin-api';
import {
  behaviourExamples,
  entityBehaviourExamples,
  FLOW_EXAMPLE_PREFIX,
  flowExamples,
  gameExamples,
  kindExamples,
  libraryExamples,
  popularExamples,
  popularFolder,
  redstoneExamples,
  rulesBehaviourExamples,
  rulesKindExamples,
  STARTERS_CATEGORY,
  scriptBehaviourExamples,
  worldExamples,
} from './examples/index';
import { bedrockExamples } from './starters/bedrock/index';
import { libraryStarters } from './starters/index';

/** One project folder of the `examples/` mirror. */
export interface LibraryMirrorProject {
  /** The folder under `examples/`, POSIX, for example `popular/glowshard` or `all-kinds`. */
  folder: string;
  /** The project's name (`msm.project.json`). */
  name: string;
  /** The project's namespace: `msm_starter` for a starter, `msm_examples` otherwise. */
  namespace: 'msm_examples' | 'msm_starter';
  /** The gallery group the folder is listed under, for example `Popular ideas` or `Starters`. */
  category: string;
  /**
   * What the folder is about: the entry's own description, or for a group the description of
   * the whole project.
   */
  description: string;
  /** Whether the project holds several library entries (a group folder). */
  group: boolean;
  /** The library entries the project is built from, in order. */
  members: readonly (ExampleProject | ProjectStarter)[];
}

/** The content starters mirrored under `examples/starters/`, in mirror order. */
export const MIRRORED_STARTER_IDS: readonly string[] = Object.freeze([
  'custom_ore',
  'custom-sword',
  'recipe_pack',
  'music_disc',
  'function_starter',
  'custom_biome',
  'jigsaw_structure',
  'worldgen_pack',
  'custom_mob',
  'pet',
  'farm-animal',
  'mount',
  'flying-mob',
  'water-mob',
  'boss',
  'scripted_ore',
  'gear-set',
  'simple-block',
  'wood-set',
  'stone-set',
  'crop',
  'tree',
  'storage-crate',
  'machine',
  'food',
  'scripted-item',
  'weapon',
  'consumable',
  'totem',
  'enchantment',
  'painting',
  'music-disc-item',
  'dimension',
  'world-islands',
  'world-mountains',
  'world-one-biome',
  'world-caves',
  'world-empty-sky',
  'portal',
  'particle',
  'status-effect',
  'throwable',
  'extra-drop',
  'potion',
  'mob-skin',
  'goat-horn',
  'vehicle-car',
  'vehicle-tank',
  'vehicle-plane',
  'vehicle-boat',
  'copper-set',
  'lights',
  'bed',
  'cake',
  'backpack',
  'custom-command',
  'creative-tab',
  'wandering-merchant',
  'village-job',
  'fluid',
  // The game flows (ADR 0117 D2; B557).
  'skyblock',
  'one-block',
  'sky-islands',
  'lucky-block',
  'adventure-map',
  'arena-game',
  'race',
  'goals',
]);

const group = (
  folder: string,
  name: string,
  category: string,
  description: string,
  members: readonly ExampleProject[],
): LibraryMirrorProject => ({
  folder,
  name,
  namespace: 'msm_examples',
  category,
  description,
  group: true,
  members,
});

const single = (folder: string, example: ExampleProject): LibraryMirrorProject => ({
  folder,
  name: example.title,
  namespace: 'msm_examples',
  category: example.category,
  description: example.description,
  group: false,
  members: [example],
});

/**
 * Every project folder of the `examples/` mirror, in a fixed order: the five group folders,
 * then the popular ideas, worlds, games (the game flows' examples, then the game types'
 * examples, which have their starters' ids), the Redstone showroom's contraptions (B905,
 * mirrored while the showroom is still unlisted, so each is checked as a project), flow examples,
 * the examples of the starters made for Bedrock (B1440) and mirrored starters.
 *
 * @throws Error When a mirrored starter id names no starter.
 */
export function libraryMirror(): LibraryMirrorProject[] {
  const gameTypes = new Set(
    libraryStarters.filter((starter) => starter.game !== undefined).map((starter) => starter.id),
  );
  return [
    group(
      'all-kinds',
      'MSM Examples',
      'Every kind',
      'One commented example of every kind of thing MSM makes, in one project: open it to see how each kind is filled in.',
      kindExamples,
    ),
    group(
      'blocks-items',
      'MSM Blocks and Items Examples',
      'Blocks and items',
      'Blocks and items that do something: tools with recipes, event chains, fuel, effects while worn, potions, particles, portals and the vanilla-style furniture, plants and copper.',
      behaviourExamples,
    ),
    group(
      'entities',
      'MSM Entity Examples',
      'Mobs',
      'Mobs with their own models, animations, skins and spawn eggs: one that attacks players and one that spawns in the wild.',
      entityBehaviourExamples,
    ),
    group(
      'scripts',
      'MSM Script Examples',
      'Scripts',
      'What scripts can do: scheduled effects, action handlers, scripted effects, counters kept across restarts, set bonuses, teleporting, boss bars and commands.',
      scriptBehaviourExamples,
    ),
    group(
      'rules',
      'MSM Rules Examples',
      'Rules',
      'Rules made without code: a lucky block that rewards or punishes, and a guard mob that warns players who come close.',
      [...rulesKindExamples, ...rulesBehaviourExamples],
    ),
    ...popularExamples.map((example) => single(`popular/${popularFolder(example)}`, example)),
    ...worldExamples.map((example) =>
      single(`worlds/${example.id.replace(/^example_world_/, '')}`, example),
    ),
    ...gameExamples.map((example) =>
      single(`games/${example.id.replace(/^example_game_/, '')}`, example),
    ),
    // The game types' examples have their starters' ids (B733, B746-B748).
    ...libraryExamples
      .filter((example) => gameTypes.has(example.id))
      .map((example) => single(`games/${example.id}`, example)),
    ...redstoneExamples.map((example) =>
      single(`redstone/${example.id.replace(/^redstone_/, '')}`, example),
    ),
    ...flowExamples.map((example) =>
      single(`flows/${example.id.slice(FLOW_EXAMPLE_PREFIX.length)}`, example),
    ),
    // The examples of the starters made for Bedrock (B1440).
    ...bedrockExamples.map((example) =>
      single(`bedrock/${example.id.replace(/^example_bedrock_/, '')}`, example),
    ),
    ...MIRRORED_STARTER_IDS.map((id): LibraryMirrorProject => {
      const starter = libraryStarters.find((entry) => entry.id === id);
      if (starter === undefined) throw new Error(`The mirror names a starter ${id} that is gone.`);
      return {
        folder: `starters/${id}`,
        name: starter.title,
        namespace: 'msm_starter',
        category: STARTERS_CATEGORY,
        description: starter.description,
        group: false,
        members: [starter],
      };
    }),
  ];
}
