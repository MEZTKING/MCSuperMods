/**
 * The library, `examples/` and `fixtures/` never hold a copy of one of Minecraft's own files
 * (ADR 0150 D9, B1230). Two rules, checked without any Mojang file:
 *
 * - **No copy.** No file of `examples/` or `fixtures/`, no picture or other file a starter or
 *   example adds, and no thing's data a starter, example or template makes has the bytes of one
 *   of Minecraft's files: each is held against the git blob hashes of every target's vendored
 *   `vendor/mcmeta/files.json` (paths and short hashes only, never contents).
 * - **Nothing at Minecraft's own place but what MSM wrote.** A thing in the `minecraft` namespace
 *   (one that changes Minecraft's own file, ADR 0150 D3) is a tag that only adds (no `replace`), a
 *   language element (with MSM's own lines), or one of {@link MSM_OWN_CHANGES}: changes MSM wrote
 *   in its own words for a check or an example, each named with why. A picture or other file in
 *   the `minecraft` namespace of a project is never allowed. `fixtures/change-minecraft-probe` is
 *   not an MSM project (the spike's own packs, B1223) and is held by the first rule only.
 *
 * A thing's data made of names alone (ids, translation keys and switches, no numbers or words:
 * `{ "type": "minecraft:fill_bucket" }`, a list of ids) says only which of Minecraft's things it
 * names, so any writer sets it down the same way: the first rule skips it ({@link namesOnly}). A
 * JSON copy rewritten in another layout is not caught by the first rule: the second keeps any
 * thing at Minecraft's own place to the named list, and the review keeps the list honest.
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ContentBundle,
  ElementKind,
  ExampleProject,
  Json,
  Plugin,
  ProjectStarter,
  ResourceLocation,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import blocksItems from '../../blocks-items/src/index';
import controls from '../../controls/src/index';
import datapack from '../../datapack/src/index';
import entities from '../../entities/src/index';
import games from '../../games/src/index';
import modelsAnim from '../../models-anim/src/index';
import resourcepack from '../../resourcepack/src/index';
import rules from '../../rules/src/index';
import scripting from '../../scripting/src/index';
import structures from '../../structures/src/index';
import worldgen from '../../worldgen/src/index';
import library, { libraryExamples, libraryStarters } from '../src/index';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const MINECRAFT = 'minecraft';

/**
 * The things in the `minecraft` namespace MSM wrote itself, in its own words, for a check or an
 * example: `<kind> <id>` and why. A new one needs a line here, so a copy cannot slip in unseen.
 */
const MSM_OWN_CHANGES: Readonly<Record<string, string>> = {
  'minecraft:atlas minecraft:blocks':
    'The per-kind example adds one picture of its own to the blocks atlas (an atlas adds to Minecraft’s).',
  'minecraft:particle minecraft:flame':
    'The per-kind example and the particle template give the flame particle a picture of their own.',
  'minecraft:post_effect minecraft:creeper':
    'The Spectator view effect template runs the project’s own shader in place of the creeper view.',
  'minecraft:item_definition minecraft:music_disc_13':
    'The Music disc starter shows its own disc’s model, falling back to Minecraft’s by name.',
  'minecraft:item_definition minecraft:stick':
    'fixtures/sample-resourcepack shows its own ruby model on a held stick, for the in-game check.',
  'minecraft:worldgen/noise minecraft:surface':
    'fixtures/worldgen-parity: the fixture’s own values for a noise the surface code reads by name.',
  'minecraft:worldgen/noise minecraft:surface_secondary':
    'fixtures/worldgen-parity: the fixture’s own values, as above.',
  'minecraft:worldgen/noise minecraft:clay_bands_offset':
    'fixtures/worldgen-parity: the fixture’s own values, as above.',
  ...Object.fromEntries(
    [
      'white',
      'orange',
      'magenta',
      'light_blue',
      'yellow',
      'lime',
      'pink',
      'gray',
      'light_gray',
      'brown',
    ].map((colour) => [
      `minecraft:loot_table minecraft:blocks/${colour}_wool`,
      'fixtures/live-views: the loot view’s own cases (ten apples and the like) at block tables.',
    ]),
  ),
  'minecraft:tag/item minecraft:wool':
    'fixtures/live-views: the tag view’s case of a list that takes the place of Minecraft’s.',
};

/** An id, a `#tag`, a translation key or a plain key: a name, never words or a number. */
const NAME = /^#?[a-z0-9_.-]+(:[a-z0-9_./-]+)?$/;

/** Whether `data` is made of names alone (see the module comment). */
function namesOnly(data: Json): boolean {
  if (typeof data === 'boolean' || data === null) return true;
  if (typeof data === 'string') return NAME.test(data);
  if (typeof data === 'number') return false;
  if (Array.isArray(data)) return data.every(namesOnly);
  return Object.values(data).every((value) => namesOnly(value as Json));
}

/** The git blob hash of `bytes`, cut as `files.json` keeps it. */
function blobHash(bytes: Uint8Array, length: number): string {
  return createHash('sha1')
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest('hex')
    .slice(0, length);
}

/** Every target's `files.json`: hash to one of Minecraft's paths with it. */
function minecraftHashes(): { hashes: Map<string, string>; length: number } {
  const targets = join(ROOT, 'packages', 'targets');
  const hashes = new Map<string, string>();
  let length = 0;
  for (const folder of readdirSync(targets)) {
    const file = join(targets, folder, 'vendor', 'mcmeta', 'files.json');
    if (!existsSync(file)) continue;
    const index = JSON.parse(readFileSync(file, 'utf8')) as { files: Record<string, string> };
    for (const [path, hash] of Object.entries(index.files)) {
      hashes.set(hash, path);
      length = hash.length;
    }
  }
  return { hashes, length };
}

const MINECRAFT_FILES = minecraftHashes();

/** Folders never walked: builds, caches and dependencies, never committed. */
const SKIPPED = new Set(['node_modules', 'build', '.gradle', 'out', 'dist', 'run']);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIPPED.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/** The repository path of a file, with `/`. */
const repoPath = (full: string): string => relative(ROOT, full).split(sep).join('/');

/** The Minecraft file a copy has the bytes of, or `undefined`. */
function copied(bytes: Uint8Array): string | undefined {
  if (bytes.length === 0) return undefined;
  return MINECRAFT_FILES.hashes.get(blobHash(bytes, MINECRAFT_FILES.length));
}

/** A thing's data in the layouts a pack's JSON is written in; none for names alone. */
function jsonForms(data: Json): Uint8Array[] {
  if (namesOnly(data)) return [];
  const encoder = new TextEncoder();
  const pretty = JSON.stringify(data, null, 2);
  return [
    encoder.encode(JSON.stringify(data)),
    encoder.encode(pretty),
    encoder.encode(`${pretty}\n`),
  ];
}

/** Why a thing in the `minecraft` namespace is allowed, or `undefined` when it is not. */
function allowed(kind: string, id: string, data: Json): string | undefined {
  if (kind.startsWith(`${MINECRAFT}:tag/`)) {
    const replaces =
      typeof data === 'object' && data !== null && !Array.isArray(data) && data.replace === true;
    if (!replaces) return 'a tag that only adds';
  }
  if (kind === `${MINECRAFT}:lang`) return 'a language element with MSM’s own lines';
  return MSM_OWN_CHANGES[`${kind} ${id}`];
}

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

function bundleOf(entry: ProjectStarter | ExampleProject): ContentBundle {
  const bundle = entry.build({
    namespace: 'demo',
    projectName: 'Demo Project',
    target,
    values: {},
  });
  if (bundle instanceof Promise) throw new Error(`${entry.id} builds asynchronously.`);
  return bundle;
}

const PLUGINS: readonly Plugin[] = [
  resourcepack,
  datapack,
  structures,
  worldgen,
  blocksItems,
  modelsAnim,
  entities,
  scripting,
  rules,
  controls,
  games,
  library,
];

describe('the library holds no copy of Minecraft’s files (ADR 0150 D9)', () => {
  it('reads every target’s index of Minecraft’s files', () => {
    expect(MINECRAFT_FILES.hashes.size).toBeGreaterThan(10_000);
  });

  it('adds no picture or file with Minecraft’s bytes, and no thing at Minecraft’s place but what MSM wrote', () => {
    const copies: string[] = [];
    const unnamed: string[] = [];
    for (const entry of [...libraryStarters, ...libraryExamples]) {
      const bundle = bundleOf(entry);
      for (const asset of bundle.assets) {
        const from = copied(asset.bytes);
        if (from !== undefined)
          copies.push(`${entry.id}: ${asset.namespace}:${asset.path} is ${from}`);
        if (asset.namespace === MINECRAFT) unnamed.push(`${entry.id}: picture ${asset.path}`);
      }
      for (const element of bundle.elements) {
        for (const form of jsonForms(element.data)) {
          const from = copied(form);
          if (from !== undefined) copies.push(`${entry.id}: ${element.id} is ${from}`);
        }
        if (!element.id.startsWith(`${MINECRAFT}:`)) continue;
        if (allowed(element.kind, element.id, element.data) === undefined) {
          unnamed.push(`${entry.id}: ${element.kind} ${element.id}`);
        }
      }
    }
    expect(copies).toEqual([]);
    expect(unnamed).toEqual([]);
  });

  it('makes no copy from a template, and a template in Minecraft’s namespace only adds or is named', async () => {
    const copies: string[] = [];
    const unnamed: string[] = [];
    const kinds = new Map<string, ElementKind>(
      PLUGINS.flatMap((plugin) =>
        (plugin.contributes?.elementKinds ?? []).map((kind) => [kind.id, kind] as const),
      ),
    );
    let checked = 0;
    for (const plugin of PLUGINS) {
      for (const template of plugin.contributes?.elementTemplates ?? []) {
        if (template.supports !== undefined && !template.supports(target)) continue;
        const namespace = template.defaultNamespace ?? 'demo';
        const path = `${template.prefix ?? ''}${template.defaultName ?? 'thing'}`;
        const id = `${namespace}:${path}` as ResourceLocation;
        const kind = kinds.get(template.kind);
        const kindDefault = (await (kind?.defaultDataFor?.(target) ?? kind?.defaultData)) as
          | Json
          | undefined;
        const data = await template.data({
          id,
          namespace,
          path,
          projectNamespace: 'demo',
          namespaces: namespace === 'demo' ? ['demo'] : ['demo', namespace],
          kindDefault: kindDefault === undefined ? undefined : structuredClone(kindDefault),
          target,
        });
        checked += 1;
        for (const form of jsonForms(data)) {
          const from = copied(form);
          if (from !== undefined) copies.push(`${template.id} is ${from}`);
        }
        if (namespace === MINECRAFT && allowed(template.kind, id, data) === undefined) {
          unnamed.push(`${template.id}: ${template.kind} ${id}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(copies).toEqual([]);
    expect(unnamed).toEqual([]);
  });

  it('holds no file in examples/ or fixtures/ with Minecraft’s bytes, and nothing at Minecraft’s place in a project but what MSM wrote', () => {
    const copies: string[] = [];
    const unnamed: string[] = [];
    const seen = new Set<string>();
    for (const top of ['examples', 'fixtures']) {
      for (const full of walk(join(ROOT, top))) {
        const path = repoPath(full);
        const bytes = readFileSync(full);
        const from = copied(bytes);
        if (from !== undefined) copies.push(`${path} is ${from}`);
        // Inside an MSM project: `<project>/content/minecraft/...` and `<project>/assets/minecraft/...`.
        const content = /^(.*)\/content\/minecraft\/.+\.json$/.exec(path);
        const asset = /^(.*)\/assets\/minecraft\/.+$/.exec(path);
        const project = content?.[1] ?? asset?.[1];
        if (project === undefined || !existsSync(join(ROOT, project, 'msm.project.json'))) continue;
        if (asset !== null) {
          unnamed.push(`${path}: a file at Minecraft’s own place`);
          continue;
        }
        const element = JSON.parse(bytes.toString('utf8')) as {
          id: string;
          kind: string;
          data: Json;
        };
        seen.add(`${element.kind} ${element.id}`);
        if (allowed(element.kind, element.id, element.data) === undefined) {
          unnamed.push(`${path}: ${element.kind} ${element.id}`);
        }
      }
    }
    expect(copies).toEqual([]);
    expect(unnamed).toEqual([]);
    // Every named change is still in use (the list shrinks with them).
    const library = new Set([
      ...[...libraryStarters, ...libraryExamples].flatMap((entry) =>
        bundleOf(entry).elements.map((element) => `${element.kind} ${element.id}`),
      ),
      ...PLUGINS.flatMap((plugin) =>
        (plugin.contributes?.elementTemplates ?? []).map(
          (template) =>
            `${template.kind} ${template.defaultNamespace ?? 'demo'}:${template.prefix ?? ''}${template.defaultName ?? 'thing'}`,
        ),
      ),
    ]);
    expect(
      Object.keys(MSM_OWN_CHANGES).filter((key) => !seen.has(key) && !library.has(key)),
    ).toEqual([]);
  });
});
