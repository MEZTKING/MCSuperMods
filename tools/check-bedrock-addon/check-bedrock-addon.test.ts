/**
 * `check-bedrock-addon` (ADR 0155 D14, B1314): green on MSM's sample on every built-in target
 * with every JSON file validated by a schema, and failing on made-up broken add-ons, each made
 * from the sample's own export with one thing broken.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets } from '@msm/targets';
import { zipSync } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type Addon, addonFromFiles } from './addon.ts';
import { type CheckName, structuralChecks } from './checks.ts';
import { ALL_TARGETS, parseArgs } from './cli.ts';
import { targetAddon } from './gather.ts';
import { checkAddon } from './run.ts';
import { checkSample, type SampleCheck } from './sample.ts';
import { loadSchemas, MSM_SCHEMA_FILES, msmSchemaFolder, PACKAGE_CORRECTIONS } from './schemas.ts';

// The sample is exported twice on each target before the tests: the hook needs the tests' time
// on a loaded machine too (it timed out at the default 10 s beside other suites).
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

// The targets that export for Bedrock, by their facts' presence (an older target leaves Export
// for Bedrock out, ADR 0158 D9; B1383c).
const TARGETS = ALL_TARGETS;
const NS = 'msm_sample_bedrock';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const samples = new Map<string, SampleCheck>();
beforeAll(async () => {
  for (const id of TARGETS) samples.set(id, await checkSample(id));
});

function sample(id: string): SampleCheck {
  const found = samples.get(id);
  if (found === undefined) throw new Error(`no sample on ${id}`);
  return found;
}

/** The sample's add-on, read afresh so a test may break it. */
async function sampleAddon(id: string): Promise<Addon> {
  const facts = (await targetAddon(id)).facts;
  return addonFromFiles(sample(id).result.files, facts);
}

/** The checks that failed on an add-on with one thing broken. */
async function failing(id: string, addon: Addon): Promise<CheckName[]> {
  const facts = (await targetAddon(id)).facts;
  const check = await checkAddon(addon, id, facts);
  return [...new Set(check.findings.map((finding) => finding.check))].sort();
}

function json(
  addon: Addon,
  pack: 'behaviour' | 'resources',
  path: string,
): Record<string, unknown> {
  const bytes = addon.packs[pack]?.get(path);
  if (bytes === undefined) throw new Error(`no ${pack} ${path}`);
  return JSON.parse(decoder.decode(bytes)) as Record<string, unknown>;
}

function put(addon: Addon, pack: 'behaviour' | 'resources', path: string, value: unknown): void {
  addon.packs[pack]?.set(path, encoder.encode(`${JSON.stringify(value, null, 2)}\n`));
}

describe.each(TARGETS)('the sample on %s', (id) => {
  it('is green, every JSON and .lang file validated by a schema', () => {
    const check = sample(id);
    expect(check.findings).toEqual([]);
    expect(check.differences).toEqual([]);
    const files = (['behaviour', 'resources'] as const).flatMap((pack) => [
      ...(addonFromFiles(check.result.files, check.gathered.input.facts).packs[pack]?.keys() ?? []),
    ]);
    const checked = files.filter((path) => path.endsWith('.json') || path.endsWith('.lang'));
    expect(check.validated.package + check.validated.msm).toBe(checked.length);
    expect(check.validated.msm).toBeGreaterThan(0);
  });

  it('holds every covered part, one function and one furnace recipe left out', () => {
    const plan = sample(id).result.plan;
    // The smelting of redstone ore, which Minecraft's own Bedrock recipes cook (ADR 0160 F22).
    expect(plan.elements.filter((one) => one.status === 'left-out').map((one) => one.id)).toEqual([
      `${NS}:java_only`,
      `${NS}:ruby_from_redstone_ore`,
    ]);
    for (const part of [
      'blocks',
      'items',
      'recipes',
      'loot',
      'mobs',
      'functions',
      'structures',
    ] as const) {
      expect(plan.counts[part], part).toBeGreaterThan(0);
    }
    expect(plan.shared.languages).toBe(2);
    expect(plan.shared.sounds).toBe(1);
    const paths = sample(id).result.origins.map((origin) => origin.path);
    expect(paths).toContain('textures/flipbook_textures.json');
    expect(paths.some((path) => path.endsWith('.mcstructure'))).toBe(true);
    expect(paths.some((path) => path.endsWith('.geo.json'))).toBe(true);
  });

  it('fails on a missing picture', async () => {
    const addon = await sampleAddon(id);
    addon.packs.resources?.delete(`textures/blocks/${NS}/ruby_log.png`);
    expect(await failing(id, addon)).toEqual(['reference']);
  });

  it('fails on a duplicate UUID', async () => {
    const addon = await sampleAddon(id);
    const behaviour = json(addon, 'behaviour', 'manifest.json');
    const resources = json(addon, 'resources', 'manifest.json');
    (resources.modules as { uuid: string }[])[0] = {
      ...(resources.modules as { uuid: string }[])[0],
      uuid: (behaviour.header as { uuid: string }).uuid,
    } as { uuid: string };
    put(addon, 'resources', 'manifest.json', resources);
    expect(await failing(id, addon)).toEqual(['uuid']);
  });

  it('fails on a `$msm` reference left in a file', async () => {
    const addon = await sampleAddon(id);
    const path = `blocks/${NS}/ruby_lamp.json`;
    const block = json(addon, 'behaviour', path);
    const body = block['minecraft:block'] as { components: Record<string, unknown> };
    body.components['minecraft:loot'] = { $msm: 'loot_table', value: `${NS}:blocks/ruby_lamp` };
    put(addon, 'behaviour', path, block);
    expect(await failing(id, addon)).toContain('leftover');
  });

  it('fails on a bad identifier', async () => {
    const addon = await sampleAddon(id);
    const path = `items/${NS}/ruby.json`;
    const item = json(addon, 'behaviour', path);
    (item['minecraft:item'] as { description: { identifier: string } }).description.identifier =
      `${NS}:Ruby-Gem`;
    put(addon, 'behaviour', path, item);
    expect(await failing(id, addon)).toContain('identifier');
  });

  it('fails on a dependency both ways', async () => {
    const addon = await sampleAddon(id);
    const behaviour = json(addon, 'behaviour', 'manifest.json');
    const resources = json(addon, 'resources', 'manifest.json');
    const header = behaviour.header as { uuid: string; version: number[] };
    resources.dependencies = [{ uuid: header.uuid, version: header.version }];
    put(addon, 'resources', 'manifest.json', resources);
    expect(await failing(id, addon)).toEqual(['dependency']);
  });

  it('fails on a block file below the facts’ format', async () => {
    const addon = await sampleAddon(id);
    const path = `blocks/${NS}/ruby_block.json`;
    const block = json(addon, 'behaviour', path);
    block.format_version = '1.21.40';
    put(addon, 'behaviour', path, block);
    expect(await failing(id, addon)).toEqual(['format']);
  });

  it("fails on a shaped recipe against MSM's own schema", async () => {
    const addon = await sampleAddon(id);
    const path = `recipes/${NS}/ruby_block_from_rubies.json`;
    const recipe = json(addon, 'behaviour', path);
    const body = recipe['minecraft:recipe_shaped'] as Record<string, unknown>;
    body.pattern = ['RRRR'];
    body.shape = 'square';
    put(addon, 'behaviour', path, recipe);
    const facts = (await targetAddon(id)).facts;
    const check = await checkAddon(addon, id, facts);
    expect(check.findings.map((finding) => [finding.check, finding.path])).toEqual([
      ['schema', path],
      ['schema', path],
    ]);
    expect(check.findings.every((finding) => finding.message.includes("MSM's recipe_shaped"))).toBe(
      true,
    );
  });

  it('fails on an unlock list holding a context, which Bedrock Dedicated Server refuses (B1445)', async () => {
    const addon = await sampleAddon(id);
    const path = `recipes/${NS}/ruby_apple_from_apple.json`;
    const recipe = json(addon, 'behaviour', path);
    const body = recipe['minecraft:recipe_shapeless'] as Record<string, unknown>;
    expect(body.unlock).toEqual({ context: 'AlwaysUnlocked' });
    body.unlock = [{ context: 'AlwaysUnlocked' }];
    put(addon, 'behaviour', path, recipe);
    const facts = (await targetAddon(id)).facts;
    const check = await checkAddon(addon, id, facts);
    expect(check.findings.map((finding) => [finding.check, finding.path])).toContainEqual([
      'schema',
      path,
    ]);
  });

  it('fails on a JSON file no schema covers', async () => {
    const addon = await sampleAddon(id);
    put(addon, 'behaviour', `recipes/${NS}/trim.json`, {
      format_version: '1.20.10',
      'minecraft:recipe_smithing_trim': {
        description: { identifier: `${NS}:trim` },
        tags: ['smithing_table'],
      },
    });
    const facts = (await targetAddon(id)).facts;
    const check = await checkAddon(addon, id, facts);
    expect(check.findings.map((finding) => finding.message)).toEqual([
      `no schema for a behaviour pack's recipes/${NS}/trim.json`,
    ]);
  });

  it('fails on a file outside its folders, a broken .lang line and an unsorted zip', async () => {
    const addon = await sampleAddon(id);
    addon.packs.behaviour?.set('scripts/main.js', encoder.encode('// nothing'));
    addon.packs.resources?.set(
      'texts/en_US.lang',
      encoder.encode('pack.name=Sample\nno equals sign\n'),
    );
    addon.zips.push({
      name: 'unsorted.mcpack',
      bytes: zipSync({ 'b.json': encoder.encode('{}'), 'a.json': encoder.encode('{}') }),
    });
    const failed = await failing(id, addon);
    expect(failed).toEqual(expect.arrayContaining(['folder', 'schema', 'zip']));
  });

  it('fails on a structure that does not read and an icon too large', async () => {
    const addon = await sampleAddon(id);
    const path = [...(addon.packs.behaviour?.keys() ?? [])].find((one) =>
      one.endsWith('.mcstructure'),
    );
    expect(path).toBeDefined();
    addon.packs.behaviour?.set(path as string, encoder.encode('not a structure'));
    const icon = addon.packs.resources?.get('pack_icon.png') as Uint8Array;
    const big = icon.slice();
    new DataView(big.buffer).setUint32(16, 512);
    new DataView(big.buffer).setUint32(20, 512);
    addon.packs.resources?.set('pack_icon.png', big);
    expect(await failing(id, addon)).toEqual(['icon', 'structure']);
  });

  it('fails when a file has no origin', async () => {
    const check = sample(id);
    const facts = check.gathered.input.facts;
    const addon = addonFromFiles(check.result.files, facts);
    addon.packs.resources?.set(`textures/blocks/${NS}/extra.png`, new Uint8Array([1]));
    const result = await checkAddon(addon, id, facts, { origins: check.result.origins });
    expect(result.findings.map((finding) => finding.check)).toEqual(['origin']);
  });
});

describe.each(TARGETS)(
  "the behaviour pack's folder rule from the facts on %s (ADR 0160 D4)",
  (id) => {
    /** The folder findings of the sample with the given behaviour files added. */
    async function folderFindings(paths: readonly string[], withFacts = true): Promise<string[]> {
      const facts = (await targetAddon(id)).facts;
      const { behaviourFiles: _files, ...older } = facts;
      const used = withFacts ? facts : older;
      const addon = addonFromFiles(sample(id).result.files, used);
      for (const path of paths) addon.packs.behaviour?.set(path, encoder.encode('{}'));
      return structuralChecks(addon, used, {})
        .filter((finding) => finding.check === 'folder')
        .map((finding) => `${finding.path}: ${finding.message}`);
    }

    it('reads the folders from the facts, which give them', async () => {
      expect((await targetAddon(id)).facts.behaviourFiles).toBeDefined();
      expect(await folderFindings([])).toEqual([]);
    });

    it('takes the folders a pack holds that MSM has no element for', async () => {
      expect(
        await folderFindings([
          'biomes/demo_marsh.json',
          'cameras/presets/demo_view.json',
          'trading/economy_trades/demo.json',
        ]),
      ).toEqual([]);
    });

    it('refuses scripts, a wrong ending, a file below a flat folder and a near miss', async () => {
      expect(
        await folderFindings([
          'cameras/demo_view.json',
          'functions/demo.json',
          'scripts/main.js',
          'texts/more/en_US.lang',
        ]),
      ).toEqual([
        'cameras/demo_view.json: is in a folder the behaviour pack does not take',
        'functions/demo.json: is not a file its folder takes',
        'scripts/main.js: is in a folder the behaviour pack does not take',
        'texts/more/en_US.lang: is not a file its folder takes',
      ]);
    });

    it('keeps the earlier rule for facts without them', async () => {
      // The sample's file of its own (B1433) is in a folder only the facts name.
      expect(await folderFindings([], false)).toEqual([
        `trading/${NS}/ruby_trades.json: is in a folder the behaviour pack does not take`,
      ]);
      expect(await folderFindings(['biomes/demo_marsh.json'], false)).toEqual([
        `trading/${NS}/ruby_trades.json: is in a folder the behaviour pack does not take`,
        'biomes/demo_marsh.json: is in a folder the behaviour pack does not take',
      ]);
    });
  },
);

describe("MSM's own schemas and the package's", () => {
  it('keeps the same bytes in every target, with the files the tool reads and their source', async () => {
    const first = TARGETS[0] as string;
    const names = (await readdir(msmSchemaFolder(first))).sort();
    expect(names).toEqual([...MSM_SCHEMA_FILES, 'SOURCE.md'].sort());
    for (const id of TARGETS) {
      expect((await readdir(msmSchemaFolder(id))).sort()).toEqual(names);
      for (const name of names) {
        const a = await readFile(new URL(name, msmSchemaFolder(first)));
        const b = await readFile(new URL(name, msmSchemaFolder(id)));
        expect(Buffer.compare(a, b), `${id} ${name}`).toBe(0);
      }
    }
  });

  it("applies each named correction of the package's schemas and names what is missing", async () => {
    const schemas = await loadSchemas(TARGETS[0] as string);
    for (const correction of PACKAGE_CORRECTIONS) {
      expect(schemas.corrections.get(correction) ?? 0, correction.schemas).toBeGreaterThan(0);
    }
    expect(schemas.missing).toEqual(['common/expression.schema.json']);
  });

  it('reads each .lang line by the rule', async () => {
    const schemas = await loadSchemas(TARGETS[0] as string);
    expect(
      schemas.validateLang('## words\n\npack.name=Ruby Mod\nitem.a.name=Ruby\t## a note\n').errors,
    ).toEqual([]);
    expect(schemas.validateLang('a=1\na=2\n= no key\nbad line\n').errors).toEqual([
      'line 2 repeats the key a',
      'line 3 is not a key=value entry: "= no key"',
      'line 4 is not a key=value entry: "bad line"',
    ]);
  });

  it('is never imported by the app or by a package’s runtime code', async () => {
    // An import, a dynamic import, a require or an export from the package (comments that name
    // it as a source are fine).
    const IMPORT =
      /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"]@minecraft\/bedrock-schemas(?:\/[^'"]*)?['"]/;
    expect(IMPORT.test("import catalog from '@minecraft/bedrock-schemas/catalog.json';")).toBe(
      true,
    );
    expect(IMPORT.test('// read from @minecraft/bedrock-schemas at the paired version')).toBe(
      false,
    );
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const found: string[] = [];
    const walk = async (folder: string): Promise<void> => {
      let entries: import('node:fs').Dirent[];
      try {
        entries = await readdir(folder, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules') await walk(path);
        } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
          if (IMPORT.test(await readFile(path, 'utf8'))) found.push(path.slice(root.length));
        }
      }
    };
    await walk(join(root, 'app', 'src'));
    for (const group of ['packages', 'packages/plugins', 'packages/targets']) {
      for (const entry of await readdir(join(root, group), { withFileTypes: true })) {
        if (entry.isDirectory()) await walk(join(root, group, entry.name, 'src'));
      }
    }
    expect(found).toEqual([]);
  });
});

describe('a target without Bedrock facts (B1383c)', () => {
  it('is neither checked nor named, and its add-on facts are refused in words', async () => {
    const without = builtInTargets
      .filter((bundle) => bundle.target.loadBedrockAddonFacts === undefined)
      .map((bundle) => bundle.target.id);
    for (const id of without) {
      expect(TARGETS).not.toContain(id);
      expect(() => parseArgs(['--sample', '--target', id])).toThrow(/Unknown target/);
      await expect(targetAddon(id)).rejects.toThrow(/has no Bedrock facts/);
    }
  });
});

describe('the command line', () => {
  it('reads its arguments', () => {
    expect(parseArgs(['--sample', '--target', 'all'])).toMatchObject({
      sample: true,
      targets: TARGETS,
    });
    expect(parseArgs(['x.mcaddon']).targets).toHaveLength(1);
    expect(() => parseArgs([])).toThrow(/Name an add-on/);
    expect(() => parseArgs(['--target', 'mc-1.0', '--sample'])).toThrow(/Unknown target/);
    expect(() => parseArgs(['--write-floor', '--sample'])).toThrow(/needs --library/);
  });
});
