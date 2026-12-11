/**
 * The library, `examples/` and `fixtures/` never hold anything brought in from someone else's
 * pack or mod (ADR 0151 D13, B1253): no starter, example or template, and no project under
 * `examples/` or `fixtures/`, holds a source record (`settings['msm.source']`, the mark of a
 * brought-in mod) or a kept file (an asset under `kept/`, a brought-in file MSM does not read),
 * but the made-up test fixtures named in {@link MADE_UP_FIXTURES}, written in MSM's own words.
 *
 * Starters and examples add content bundles (elements and assets, never settings), so for them
 * the test holds every asset path and every thing's data; for the folders it reads each
 * project's `msm.project.json` and walks its `assets/`.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ContentBundle,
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

/** The setting of a brought-in mod's source records (`app/src/renderer/src/bring-in/source-record.ts`). */
const SOURCE_SETTING = 'msm.source';

/** The asset folder of kept files (`@msm/exporters`' `KEPT_FOLDER`). */
const KEPT = 'kept';

/**
 * Projects under `examples/` or `fixtures/` allowed to hold a source record or kept files: only
 * made-up packs written in MSM's own words for a test, each with why. None today.
 */
const MADE_UP_FIXTURES: Readonly<Record<string, string>> = {};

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

const repoPath = (full: string): string => relative(ROOT, full).split(sep).join('/');

/** Whether `data` holds the source setting's key anywhere. */
function holdsSourceKey(data: Json): boolean {
  if (Array.isArray(data)) return data.some(holdsSourceKey);
  if (typeof data !== 'object' || data === null) return false;
  return Object.entries(data).some(
    ([key, value]) => key === SOURCE_SETTING || holdsSourceKey(value),
  );
}

const isKept = (assetPath: string): boolean =>
  assetPath === KEPT || assetPath.startsWith(`${KEPT}/`);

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

describe('the library holds nothing brought in (ADR 0151 D13)', () => {
  it('adds no kept file and no source record from a starter or example', () => {
    const found: string[] = [];
    let entries = 0;
    for (const entry of [...libraryStarters, ...libraryExamples]) {
      entries += 1;
      const bundle = bundleOf(entry);
      for (const asset of bundle.assets) {
        if (isKept(asset.path))
          found.push(`${entry.id}: kept file ${asset.namespace}:${asset.path}`);
      }
      for (const element of bundle.elements) {
        if (holdsSourceKey(element.data))
          found.push(`${entry.id}: ${element.id} names ${SOURCE_SETTING}`);
      }
    }
    expect(entries).toBeGreaterThan(300);
    expect(found).toEqual([]);
  });

  it('makes no source record from a template', async () => {
    const found: string[] = [];
    let checked = 0;
    for (const plugin of PLUGINS) {
      for (const template of plugin.contributes?.elementTemplates ?? []) {
        if (template.supports !== undefined && !template.supports(target)) continue;
        const namespace = template.defaultNamespace ?? 'demo';
        const path = `${template.prefix ?? ''}${template.defaultName ?? 'thing'}`;
        const data = await template.data({
          id: `${namespace}:${path}` as ResourceLocation,
          namespace,
          path,
          projectNamespace: 'demo',
          namespaces: namespace === 'demo' ? ['demo'] : ['demo', namespace],
          kindDefault: undefined,
          target,
        });
        checked += 1;
        if (holdsSourceKey(data)) found.push(template.id);
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(found).toEqual([]);
  });

  it('holds no project in examples/ or fixtures/ with a source record or a kept file', () => {
    const found: string[] = [];
    let projects = 0;
    for (const top of ['examples', 'fixtures']) {
      for (const full of walk(join(ROOT, top))) {
        const path = repoPath(full);
        if (path.endsWith('/msm.project.json')) {
          const folder = path.slice(0, -'/msm.project.json'.length);
          projects += 1;
          if (MADE_UP_FIXTURES[folder] !== undefined) continue;
          const header = JSON.parse(readFileSync(full, 'utf8')) as { settings?: Json };
          const settings = header.settings;
          if (
            typeof settings === 'object' &&
            settings !== null &&
            !Array.isArray(settings) &&
            settings[SOURCE_SETTING] !== undefined
          ) {
            found.push(`${folder}: ${SOURCE_SETTING}`);
          }
          continue;
        }
        // `<project>/assets/<namespace>/kept/...` inside an MSM project.
        const kept = /^(.*)\/assets\/[^/]+\/kept\/.+$/.exec(path);
        const folder = kept?.[1];
        if (folder === undefined || !existsSync(join(ROOT, folder, 'msm.project.json'))) continue;
        if (MADE_UP_FIXTURES[folder] === undefined) found.push(`${path}: a kept file`);
      }
    }
    expect(projects).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });

  it('names only made-up fixtures that still exist', () => {
    for (const folder of Object.keys(MADE_UP_FIXTURES)) {
      expect(existsSync(join(ROOT, folder, 'msm.project.json')), folder).toBe(true);
    }
  });
});
