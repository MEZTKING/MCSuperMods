/**
 * The curated half of this target's change set from `mc-1.21.11` (ADR 0136 D2, ADR 0158 A6), laid
 * over the generated half that `tools/diff-targets` wrote into `vendor/changes/generated.json`.
 * The generated half is vendored data, read on first use, so this half is a function of it rather
 * than an import of it: `loadChanges` (`load.ts`) reads the generated half and merges the two.
 *
 * The set spans three releases (1.21.11 to 26.3), about 2,000 changes, so it is curated by family
 * rather than one by one: each family is a rule over the generated changes (a registry, a schema
 * prefix, an area) with one plain sentence, a hint where the user acts, and an in-game check
 * where a mod that moves should be looked at. Families:
 *
 * - **Type registries** whose members only the game's codecs name (block types, feature types,
 *   loot condition, function and number provider types, recipe serializers and the rest): no
 *   project names one as content, and the older target's conversion (`mc-1.21.11`'s
 *   `migrateTo`, over `src/formats/`) writes the formats that used them the new way, so they are
 *   handled `none` and left out of the removed ids a move looks for (`removed-ids.ts`).
 * - **Moved registries** (configured features and carvers under `worldgen/feature` and
 *   `worldgen/carver`, the types under `*_type`): `none`, the lowering writes each version's folder.
 * - **Content removed** (advancements, recipes, configured features, tags, models, textures):
 *   reported by a move up with a hint, as the second target does.
 * - **Formats**: the formats the older target converts on a move up are `none` with a sentence;
 *   the others stay `manual` with a sentence and a hint, and the gated schema names each place.
 * - **Pack formats and the data version**, with their in-game checks.
 *
 * Renames: a content member the diff names a rename of with certainty (the same words, one
 * candidate, no data shape: recipes and advancements of the stonecutter, a few textures, models,
 * configured features and tags) is confirmed with shape `none`, so a move reports it with its new
 * name and never rewrites it; every other candidate stays a removal with a hint. The renamed
 * formats are the older target's to convert, never an id step's.
 */

import type { TargetChange, TargetChangeSet } from '@msm/plugin-api';
import type { CuratedChange, CuratedChangeSet } from '@msm/target-migrate';

/** The version this set leads to, for the sentences. */
const VERSION = '26.3';

/** The target this set runs from. */
export const FROM = 'mc-1.21.11';
/** The target that holds this set. */
export const TO = 'mc-26.3';

/**
 * Registries whose members only the game's own codecs name, by the noun a sentence uses. A
 * project never holds one of their ids as content; a format that named one is the older target's
 * to convert.
 */
export const TYPE_REGISTRIES: Readonly<Record<string, string>> = Object.freeze({
  block_entity_type: 'block entity type',
  block_type: 'block type',
  chunk_status: 'world generation step',
  command_argument_type: 'command argument type',
  entity_sub_predicate_type: 'entity check',
  loot_condition_type: 'loot condition type',
  loot_function_type: 'loot function type',
  loot_number_provider_type: 'number provider type',
  memory_module_type: 'mob memory',
  recipe_serializer: 'recipe type',
  test_environment_definition_type: 'test environment type',
  'worldgen/block_state_provider_type': 'block chooser type',
  'worldgen/carver': 'carver type',
  'worldgen/density_function_type': 'density function type',
  'worldgen/feature': 'feature type',
  'worldgen/placement_modifier_type': 'placement type',
});

/** Content registries a mod names by id, by the noun a sentence uses. */
const CONTENT_REGISTRIES: Readonly<Record<string, string>> = Object.freeze({
  advancement: 'advancement',
  atlas: 'texture atlas',
  data_component_type: 'item component',
  decorated_pot_pattern: 'pot pattern',
  model: 'model',
  post_effect: 'post effect',
  recipe: 'recipe',
  'tag/block': 'block tag',
  'tag/item': 'item tag',
  'tag/worldgen/structure': 'structure tag',
  texture: 'texture',
  'worldgen/configured_feature': 'configured feature',
});

/** The registries 1.21.11 named otherwise, as moved, by the folder or thing each holds. */
const MOVED_WORDS: Readonly<Record<string, string>> = Object.freeze({
  'worldgen/configured_feature':
    'configured features in worldgen/feature, the folder 1.21.11 called worldgen/configured_feature',
  'worldgen/configured_carver':
    'configured carvers in worldgen/carver, the folder 1.21.11 called worldgen/configured_carver',
  'worldgen/feature': 'the feature types under feature_type',
  'worldgen/carver': 'the carver types under carver_type',
  'worldgen/material_condition': 'the surface rule conditions under material_condition_type',
  'worldgen/material_rule': 'the surface rules under material_rule_type',
});

/**
 * A family of format changes: schema paths that start with one of `prefixes`, the noun of what
 * they describe, and whether the older target converts them on a move up.
 */
interface FormatFamily {
  prefixes: readonly string[];
  noun: string;
  converted: boolean;
  inGameCheck?: string;
}

/** The format families, the first that matches a change's subject wins. */
const FORMAT_FAMILIES: readonly FormatFamily[] = [
  {
    prefixes: [
      'minecraft:loot_function/',
      'minecraft:loot_pool_entry/',
      'minecraft:loot_condition/',
      '::java::data::loot::',
      '::java::data::number_provider::',
      '::java::data::item_modifier::',
      '::java::data::slot_source::',
      'minecraft:slot_source/',
      'minecraft:resource/loot_table',
      'minecraft:resource/item_modifier',
    ],
    noun: 'loot tables and item modifiers',
    converted: true,
    inGameCheck: 'Open the chests, break the blocks and defeat the mobs whose loot your mod sets.',
  },
  {
    prefixes: [
      '::java::data::predicate::',
      'minecraft:resource/predicate',
      '::java::data::advancement::',
      'minecraft:trigger/',
      'minecraft:entity_sub_predicate/',
      'minecraft:data_component_predicate/',
    ],
    noun: 'predicates and advancements',
    converted: true,
    inGameCheck: 'Earn each of your advancements and check that it unlocks as before.',
  },
  {
    prefixes: [
      'minecraft:feature_config/',
      '::java::data::worldgen::feature::',
      'minecraft:block_state_provider/',
      'minecraft:placement_modifier/',
      'minecraft:density_function/',
      'minecraft:template_processor/',
      'minecraft:rule_block_entity_modifier/',
      'minecraft:resource/trim_material',
      '::java::util::BlockState',
      '::java::util::fluid_state::',
    ],
    noun: 'world generation features, density functions, structure pieces and trim materials',
    converted: true,
    inGameCheck: 'Make a new world and find the features and structures your mod adds.',
  },
  {
    prefixes: [
      'minecraft:resource/worldgen',
      '::java::data::worldgen::',
      'minecraft:carver_config/',
      'minecraft:material_condition/',
    ],
    noun: 'noise settings, biomes and carvers',
    converted: false,
    inGameCheck: 'Make a new world with your terrain and compare it with the same seed before.',
  },
  {
    prefixes: ['minecraft:recipe_serializer/'],
    noun: 'recipes',
    converted: false,
    inGameCheck: 'Craft or cook each of your recipes once.',
  },
  {
    prefixes: [
      'minecraft:resource/',
      '::java::data::variants::',
      'minecraft:test_environment_definition/',
      'minecraft:environment_attribute',
    ],
    noun: 'mob looks, sounds, dimension types, timelines and test environments',
    converted: false,
  },
  {
    prefixes: [
      '::java::assets::',
      'minecraft:special_item_model/',
      'minecraft:block/',
      'minecraft:particle/',
    ],
    noun: 'models, item models and particles',
    converted: false,
    inGameCheck: 'Look at your blocks and items in the hand, in the inventory and placed.',
  },
  {
    prefixes: [
      'minecraft:data_component/',
      '::java::world::component::',
      'minecraft:block_entity/',
      'minecraft:entity/',
      '::java::world::entity::',
      'minecraft:memory_module/',
    ],
    noun: 'item components and the saved data of blocks and mobs',
    converted: false,
    inGameCheck: 'Give yourself your items and summon your mobs, and check that each is as before.',
  },
  {
    prefixes: ['::java::util::text::', '::java::data::dialog::'],
    noun: 'texts and dialogs',
    converted: false,
  },
];

/** The family of a format change, if any. */
function familyOf(change: TargetChange): FormatFamily | undefined {
  return FORMAT_FAMILIES.find((family) =>
    family.prefixes.some((prefix) => change.subject.startsWith(prefix)),
  );
}

/** The curated entry of one generated change, or undefined when it needs none. */
function entryFor(change: TargetChange): CuratedChange | undefined {
  const { id } = change;
  if (change.area === 'ids') {
    if (change.what === 'registry-moved') {
      const words = MOVED_WORDS[change.subject];
      return {
        id,
        sentence: `Minecraft ${VERSION} keeps ${words ?? `${change.subject} under ${String(change.to)}`}; MCSuperMods writes each version's folders by itself.`,
      };
    }
    const registry = change.registry ?? '';
    const member = typeof change.from === 'string' ? change.from : change.subject;
    const typeNoun = TYPE_REGISTRIES[registry];
    if (typeNoun !== undefined) {
      return {
        id,
        handling: 'none',
        sentence: `Minecraft ${VERSION} has no ${typeNoun} ${member}: when your mod moves, MCSuperMods writes what used it the new way where it can, and Things to fix names anything left.`,
      };
    }
    const noun =
      CONTENT_REGISTRIES[registry] ??
      (registry.startsWith('experiment/') ? 'experimental trade' : undefined);
    if (noun === undefined) return undefined;
    const tag = registry.startsWith('tag/') ? '#' : '';
    const candidate = change.candidate;
    if (
      candidate?.kind === 'rename' &&
      candidate.name === 1 &&
      candidate.ambiguous !== true &&
      candidate.shape === 'none'
    ) {
      // A rename the diff names with certainty (the same words, one candidate): confirmed with
      // no shape, so it is reported with its new name and never rewritten.
      return {
        id,
        rename: { to: candidate.to, shape: 'none' },
        sentence: `Minecraft ${VERSION} renames the ${noun} ${tag}minecraft:${member} to ${tag}minecraft:${candidate.to}.`,
        hint: `use ${tag}minecraft:${candidate.to}, its new name`,
      };
    }
    return {
      id,
      sentence: `Minecraft ${VERSION} no longer has the ${noun} ${tag}minecraft:${member}.`,
      hint: `use another ${noun}, or make one of your own`,
    };
  }
  if (change.area === 'formats') {
    if (change.handling === 'none') return undefined;
    const family = familyOf(change);
    if (family === undefined) return undefined;
    if (family.converted) {
      return {
        id,
        handling: 'none',
        sentence: `Minecraft ${VERSION} writes ${family.noun} differently from 1.21.11; MCSuperMods writes yours the new way when your mod moves.`,
        ...(family.inGameCheck === undefined ? {} : { inGameCheck: family.inGameCheck }),
      };
    }
    return {
      id,
      sentence: `Minecraft ${VERSION} writes ${family.noun} differently from 1.21.11.`,
      hint: `check your ${family.noun} after the move: Things to fix names each place that needs a change`,
      ...(family.inGameCheck === undefined ? {} : { inGameCheck: family.inGameCheck }),
    };
  }
  if (change.area === 'commands' && change.handling !== 'none') {
    return {
      id,
      sentence: `Minecraft ${VERSION} changes the command /${change.subject}.`,
      hint: 'check the functions and command blocks that use it: the function checker marks each line',
      inGameCheck: 'Run the functions your mod adds and check that each works as before.',
    };
  }
  if (change.area === 'block-states' && change.what === 'default-changed') {
    return {
      id,
      handling: 'none',
      sentence: `In Minecraft ${VERSION} a ${change.subject.replace(/_/g, ' ')} placed with no ${change.field ?? 'state'} given takes ${String(change.to)}, not ${String(change.from)}; a block state you give is kept.`,
    };
  }
  return undefined;
}

/** The pack format and data version entries, written as the second target's are. */
const PACKS: readonly CuratedChange[] = [
  {
    id: 'packs:data_pack_format',
    sentence: `Minecraft ${VERSION} has a new data pack format; MCSuperMods writes it when it exports.`,
    inGameCheck:
      'Open the world with your data pack and check that the game does not mark it as made for another version.',
  },
  {
    id: 'packs:resource_pack_format',
    sentence: `Minecraft ${VERSION} has a new resource pack format; MCSuperMods writes it when it exports.`,
    inGameCheck:
      "Look at your resource pack in the game's list and check that it is not marked as made for another version.",
  },
  {
    id: 'packs:data_version',
    sentence: `Minecraft ${VERSION} saves worlds with a new data version: a world opened there is upgraded and cannot go back to 1.21.11.`,
  },
];

/**
 * This target's curated change set from `mc-1.21.11`, over `generated` (the vendored generated
 * half). Pure: the same generated set gives an equal curated set.
 *
 * @param generated - The generated half, as `tools/diff-targets` wrote it.
 * @returns The curated half.
 */
export function curatedFor(generated: TargetChangeSet): CuratedChangeSet {
  const packIds = new Set(PACKS.map((entry) => entry.id));
  const changes: CuratedChange[] = [];
  for (const change of generated.changes) {
    if (packIds.has(change.id)) continue;
    const entry = entryFor(change);
    if (entry !== undefined) changes.push(entry);
  }
  const present = new Set(generated.changes.map((change) => change.id));
  return {
    from: FROM,
    to: TO,
    changes: [...changes, ...PACKS.filter((entry) => present.has(entry.id))],
  };
}
