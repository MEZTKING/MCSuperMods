/**
 * The names check of ADR 0155 A3: every Bedrock name in the built-in targets' add-on facts is a
 * name of the published packages at the paired version, and the packages' version is the
 * targets' paired Bedrock version. Pure: the command line (`cli.ts`) reads the installed
 * `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas` and the targets' facts and hands
 * them in, so the tests can feed it made-up names.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';

/** What `@minecraft/vanilla-data` names at its version. */
export interface VanillaNames {
  version: string;
  blocks: ReadonlySet<string>;
  items: ReadonlySet<string>;
  entities: ReadonlySet<string>;
  biomes: ReadonlySet<string>;
  effects: ReadonlySet<string>;
  enchantments: ReadonlySet<string>;
}

/** What `@minecraft/bedrock-schemas` names at its version, as the facts use it. */
export interface SchemaNames {
  version: string;
  /** The properties of the block components schema. */
  blockComponents: ReadonlySet<string>;
  /** `minecraft:<name>` for each `forms/item_components/minecraft_<name>.form.json`. */
  itemComponents: ReadonlySet<string>;
  /** `minecraft:<name>` for each `forms/entity/minecraft_<name>.form.json`, `.` as `_`. */
  entityForms: ReadonlySet<string>;
  /** Every `minecraft:` name the spawn rules schemas hold. */
  spawnRuleNames: ReadonlySet<string>;
  /** The sound definitions schema's categories. */
  soundCategories: readonly string[];
  /** The language codes of the languages schema. */
  languages: readonly string[];
  /** The whole text of the package's schemas and forms, for names found only in prose. */
  text: string;
}

/** One built-in target's facts. */
export interface TargetNames {
  id: string;
  /** `ConversionFacts.bedrock.version`, five numbers. */
  pairedVersion: readonly number[];
  facts: BedrockAddonFacts;
}

/** `[1, 26, 60, 0, 0]` as a package version, `1.26.60`. */
export function packageVersionOf(version: readonly number[]): string {
  return version.slice(0, 3).join('.');
}

/** An entity form's name: `minecraft:behavior.random_stroll` as `minecraft:behavior_random_stroll`. */
const formName = (name: string): string => name.replace(/\./g, '_');

/**
 * Every problem, one sentence each; none when the names and versions agree.
 */
export function checkNames(
  targets: readonly TargetNames[],
  vanilla: VanillaNames,
  schemas: SchemaNames,
): string[] {
  const problems: string[] = [];
  for (const { id, pairedVersion, facts } of targets) {
    const paired = packageVersionOf(pairedVersion);
    if (vanilla.version !== paired) {
      problems.push(
        `${id}: @minecraft/vanilla-data is ${vanilla.version}, the paired version ${paired}`,
      );
    }
    if (schemas.version !== paired) {
      problems.push(
        `${id}: @minecraft/bedrock-schemas is ${schemas.version}, the paired version ${paired}`,
      );
    }
    if (packageVersionOf(facts.version) !== paired) {
      problems.push(
        `${id}: the add-on facts name ${packageVersionOf(facts.version)}, the paired version ${paired}`,
      );
    }
    const lists: [string, readonly string[], ReadonlySet<string>][] = [
      ['biome', facts.names.biomes, vanilla.biomes],
      ['entity', facts.names.entities, vanilla.entities],
      ['effect', facts.names.effects, vanilla.effects],
      ['enchantment', facts.names.enchantments, vanilla.enchantments],
    ];
    for (const [what, names, known] of lists) {
      for (const name of names) {
        if (!known.has(name))
          problems.push(`${id}: Bedrock ${paired} has no ${what} called ${name}`);
      }
    }
    for (const name of facts.notInPairedVersion.blocks) {
      if (vanilla.blocks.has(name))
        problems.push(
          `${id}: the block ${name} is in Bedrock ${paired}, so it is no name of a newer version only`,
        );
    }
    for (const name of facts.notInPairedVersion.items) {
      if (vanilla.items.has(name))
        problems.push(
          `${id}: the item ${name} is in Bedrock ${paired}, so it is no name of a newer version only`,
        );
    }
    for (const name of Object.values(facts.blocks.components)) {
      if (!schemas.blockComponents.has(name))
        problems.push(`${id}: no block component called ${name}`);
    }
    for (const name of Object.values(facts.items.components)) {
      if (!schemas.itemComponents.has(name))
        problems.push(`${id}: no item component called ${name}`);
    }
    const entityNames = [
      ...Object.values(facts.entities.components),
      ...Object.values(facts.entities.goals).flatMap((goal) =>
        goal === null ? [] : [goal.behaviour],
      ),
    ];
    for (const name of entityNames) {
      if (!schemas.entityForms.has(formName(name)))
        problems.push(`${id}: no entity component or behaviour called ${name}`);
    }
    for (const name of Object.values(facts.spawnRules.conditions)) {
      if (!schemas.spawnRuleNames.has(name))
        problems.push(`${id}: no spawn rule condition called ${name}`);
    }
    if (facts.sounds.categories.join(' ') !== [...schemas.soundCategories].sort().join(' ')) {
      problems.push(`${id}: the sound categories are not the schemas package's`);
    }
    if (facts.languages.codes.join(' ') !== [...schemas.languages].sort().join(' ')) {
      problems.push(`${id}: the language codes are not the schemas package's`);
    }
    const prose = [
      ...Object.values(facts.blocks.traits),
      ...Object.values(facts.items.toolTiers),
      ...facts.recipes.ingredientTags,
    ];
    for (const name of prose) {
      if (!schemas.text.includes(name))
        problems.push(`${id}: the schemas package never names ${name}`);
    }
  }
  return problems;
}
