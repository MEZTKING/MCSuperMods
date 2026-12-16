/**
 * The command line of the names check: reads the installed `@minecraft/vanilla-data` and
 * `@minecraft/bedrock-schemas` (devDependencies of `@msm/tools` only, ADR 0155 A3 and A11) and
 * every built-in target's add-on facts through `@msm/targets`, so the paired version stays a fact
 * of the targets, and prints the problems.
 *
 * @packageDocumentation
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets } from '@msm/targets';
import { checkNames, type SchemaNames, type TargetNames, type VanillaNames } from './check.ts';

/** The folder of a package installed for `@msm/tools` (neither exports its `package.json`). */
function packageFolder(name: string): string {
  return fileURLToPath(new URL(`../node_modules/${name}/`, import.meta.url));
}

async function versionOf(folder: string): Promise<string> {
  const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as {
    version: string;
  };
  return manifest.version;
}

/** The names `@minecraft/vanilla-data` exports, by kind. */
export async function readVanillaNames(): Promise<VanillaNames> {
  const data = (await import('@minecraft/vanilla-data')) as unknown as Record<
    string,
    Record<string, string>
  >;
  const set = (name: string): Set<string> => new Set(Object.values(data[name] ?? {}));
  return {
    version: await versionOf(packageFolder('@minecraft/vanilla-data')),
    blocks: set('MinecraftBlockTypes'),
    items: set('MinecraftItemTypes'),
    entities: set('MinecraftEntityTypes'),
    biomes: set('MinecraftBiomeTypes'),
    effects: set('MinecraftEffectTypes'),
    enchantments: set('MinecraftEnchantmentTypes'),
  };
}

/** Every `.json` file under a folder, with its text. */
async function jsonFiles(folder: string): Promise<[string, string][]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Promise.all(
    files.map(async (file) => [file, await readFile(file, 'utf8')] as [string, string]),
  );
}

/** `minecraft:<name>` for each `minecraft_<name>.form.json` of a forms folder. */
async function formNames(folder: string): Promise<Set<string>> {
  const names = new Set<string>();
  for (const file of await readdir(folder)) {
    const match = /^minecraft_(.+)\.form\.json$/.exec(file);
    if (match !== null) names.add(`minecraft:${match[1]}`);
  }
  return names;
}

/** The names `@minecraft/bedrock-schemas` holds, as the check uses them. */
export async function readSchemaNames(): Promise<SchemaNames> {
  const root = packageFolder('@minecraft/bedrock-schemas');
  const schemas = join(root, 'schemas');
  const blockComponents = JSON.parse(
    await readFile(join(schemas, 'bp', 'blocks', 'block_components.schema.json'), 'utf8'),
  ) as { properties?: Record<string, unknown> };
  const spawnRules = await jsonFiles(join(schemas, 'bp', 'spawn_rules'));
  const sounds = JSON.parse(
    await readFile(join(schemas, 'rp', 'sounds', 'index.schema.json'), 'utf8'),
  ) as {
    properties: {
      sound_definitions: {
        additionalProperties: { properties: { category: { enum: string[] } } };
      };
    };
  };
  const languages = await readFile(join(schemas, 'rp', 'texts', 'languages.schema.json'), 'utf8');
  const all = [...(await jsonFiles(schemas)), ...(await jsonFiles(join(root, 'forms')))];
  return {
    version: await versionOf(root),
    blockComponents: new Set(Object.keys(blockComponents.properties ?? {})),
    itemComponents: await formNames(join(root, 'forms', 'item_components')),
    entityForms: await formNames(join(root, 'forms', 'entity')),
    spawnRuleNames: new Set(
      spawnRules.flatMap(([, text]) =>
        [...text.matchAll(/"(minecraft:[a-z_]+)"/g)].map((m) => m[1] as string),
      ),
    ),
    soundCategories:
      sounds.properties.sound_definitions.additionalProperties.properties.category.enum,
    languages: [
      ...new Set(
        [...languages.matchAll(/languages: ([a-z]{2}_[A-Z]{2})/g)].map((m) => m[1] as string),
      ),
    ],
    text: all.map(([, text]) => text).join('\n'),
  };
}

/**
 * The paired version and add-on facts of every built-in target that has them: an older target
 * leaves Export to Bedrock out by design (ADR 0158 D9), so it gives neither and is not checked
 * (B1383c). A target with one and not the other is an error.
 */
export async function readTargetNames(): Promise<TargetNames[]> {
  const out: TargetNames[] = [];
  for (const { target } of builtInTargets) {
    if (target.loadConversionFacts === undefined && target.loadBedrockAddonFacts === undefined) {
      continue;
    }
    const conversion = await target.loadConversionFacts?.();
    const facts = await target.loadBedrockAddonFacts?.();
    if (conversion === undefined || facts === undefined) {
      throw new Error(`${target.id} gives no conversion or add-on facts`);
    }
    out.push({ id: target.id, pairedVersion: conversion.bedrock.version, facts });
  }
  return out;
}

/** Runs the check; returns the exit code. */
export async function main(args: readonly string[]): Promise<number> {
  if (args.length > 0 && !(args.length === 1 && args[0] === '--check')) {
    console.error('usage: node tools/bedrock-names/index.ts [--check]');
    return 2;
  }
  const problems = checkNames(
    await readTargetNames(),
    await readVanillaNames(),
    await readSchemaNames(),
  );
  if (problems.length > 0) {
    console.error(`bedrock-names: ${problems.length} problem(s)`);
    for (const problem of problems) console.error(`  ${problem}`);
    return 1;
  }
  console.log(
    "bedrock-names: every Bedrock name in the targets' add-on facts is in the installed packages, at the paired version",
  );
  return 0;
}
