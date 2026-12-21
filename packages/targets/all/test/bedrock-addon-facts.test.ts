import { readFile } from 'node:fs/promises';
import type { BedrockAddonFacts, BedrockFileType, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, targetById } from '../src/index';

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const targets = builtInTargets
  .filter((bundle) => bundle.target.support !== 'older')
  .map((bundle) => bundle.target);

/** A target's vendored JSON file. */
async function vendoredOf(
  id: string,
  key: 'mcmetaCommands' | 'mcmetaRegistries',
): Promise<unknown> {
  const bundle = targetById(id);
  if (bundle === undefined) throw new Error(`no target ${id}`);
  return readVendoredJson(bundle, key, (url) => readFile(url));
}

/** B1300's names (`docs/reference/spikes/b1300/counts.json`). */
const COUNTS = new URL('../../../../docs/reference/spikes/b1300/counts.json', import.meta.url);

/** Every file type of ADR 0155 D6 that carries a `format_version`, and those that do not. */
const FILE_TYPES: readonly BedrockFileType[] = [
  'animation',
  'animation_controller',
  'block',
  'blocks_list',
  'client_entity',
  'entity',
  'flipbook',
  'geometry',
  'item',
  'item_texture',
  'recipe',
  'render_controller',
  'sound_definitions',
  'spawn_rules',
  'terrain_texture',
];
const WITHOUT_VERSION = ['flipbook', 'item_texture', 'terrain_texture'];

async function factsOf(target: Target): Promise<BedrockAddonFacts> {
  const facts = await target.loadBedrockAddonFacts?.();
  if (facts === undefined) throw new Error(`${target.id} has no add-on facts`);
  return facts;
}

/** Every list of strings in the facts, with where it is. */
function stringLists(value: unknown, at: string, out: [string, string[]][]): void {
  if (Array.isArray(value)) {
    if (value.every((one) => typeof one === 'string')) out.push([at, value as string[]]);
    else {
      for (const [index, one] of value.entries()) stringLists(one, `${at}[${index}]`, out);
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, one] of Object.entries(value)) {
      // A command row's rewrites name its arguments in order (B1309), not a sorted list.
      if (key !== 'rewrites') stringLists(one, `${at}.${key}`, out);
    }
  }
}

const sorted = (list: readonly string[]): string[] =>
  [...list].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/** `major.minor.patch` as numbers, a missing patch as 0. */
const versionOf = (text: string): number[] => [...text.split('.').map(Number), 0, 0].slice(0, 3);

const atLeast = (text: string, least: string): boolean => {
  const [a, b] = [versionOf(text), versionOf(least)];
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) > (b[i] as number);
  }
  return true;
};

describe('the Bedrock add-on facts of the built-in targets (ADR 0155 D5, A2, A3)', () => {
  it('every current target gives them through a hook that is not enumerable', async () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    for (const target of targets) {
      expect(typeof target.loadBedrockAddonFacts, target.id).toBe('function');
      expect(Object.keys(target)).not.toContain('loadBedrockAddonFacts');
      const facts = await factsOf(target);
      expect(await target.loadBedrockAddonFacts?.(), target.id).toBe(facts);
      // Plain data, for a host to send between processes.
      expect(structuredClone(facts), target.id).toEqual(facts);
    }
  });

  it('keeps the shared modules the same files in every target', async () => {
    for (const file of ['shared.ts', 'commands.ts', 'components.ts', 'cooked-by-minecraft.json']) {
      const sources = await Promise.all(
        targets.map((target) =>
          readFile(
            new URL(`../../${target.id}/src/bedrock-addon-facts/${file}`, import.meta.url),
            'utf8',
          ),
        ),
      );
      for (const source of sources) expect(source, file).toBe(sources[0]);
    }
  });

  it("names the paired version the conversion facts name, and the manifests' minimum", async () => {
    for (const target of targets) {
      const facts = await factsOf(target);
      const conversion = await target.loadConversionFacts?.();
      expect(facts.version, target.id).toEqual(conversion?.bedrock.version);
      expect(facts.minEngineVersion).toEqual(facts.version.slice(0, 3));
      expect(facts.manifest.formatVersion).toBe(2);
      expect(facts.manifest.dependent).toBe('behaviour');
    }
  });

  it('has a format version for every file type, block and item at least 1.26.0', async () => {
    for (const target of targets) {
      const { formatVersions } = await factsOf(target);
      expect(sorted(Object.keys(formatVersions))).toEqual(FILE_TYPES);
      for (const type of FILE_TYPES) {
        const version = formatVersions[type];
        if (WITHOUT_VERSION.includes(type)) expect(version, type).toBeNull();
        else expect(version, type).toMatch(/^\d+\.\d+(\.\d+)?$/);
      }
      expect(atLeast(formatVersions.block as string, '1.26.0')).toBe(true);
      expect(atLeast(formatVersions.item as string, '1.26.0')).toBe(true);
    }
  });

  it('keeps every list of names sorted, and the command rows by their Java path', async () => {
    for (const target of targets) {
      const facts = await factsOf(target);
      const lists: [string, string[]][] = [];
      stringLists(facts, 'facts', lists);
      expect(lists.length).toBeGreaterThan(20);
      for (const [at, list] of lists) expect(list, `${target.id} ${at}`).toEqual(sorted(list));
      const paths = facts.commands.rows.map((row) => row.java);
      expect(paths).toEqual(sorted(paths));
      expect(new Set(paths).size).toBe(paths.length);
    }
  });

  it("names what Minecraft's own Bedrock furnace recipes cook, by station (ADR 0160 F22, FX15)", async () => {
    for (const target of targets) {
      const { recipes } = await factsOf(target);
      const cooked = recipes.cookedByMinecraft;
      expect(cooked, target.id).toBeDefined();
      const stations = [
        ...new Set(
          Object.values(recipes.types)
            .filter((twin) => twin.definition === 'minecraft:recipe_furnace')
            .flatMap((twin) => twin.tags),
        ),
      ].sort();
      expect(Object.keys(cooked ?? {}).sort()).toEqual(stations);
      const registries = (await vendoredOf(target.id, 'mcmetaRegistries')) as Record<
        string,
        string[]
      >;
      const items = new Set((registries.item ?? []).map((id) => `minecraft:${id}`));
      for (const [station, list] of Object.entries(cooked ?? {})) {
        expect(list.length, station).toBeGreaterThan(0);
        expect(new Set(list).size, station).toBe(list.length);
        for (const id of list) expect(items.has(id), `${station} ${id}`).toBe(true);
      }
      // The furnace cooks every ore the blast furnace does, and the smoker's food.
      for (const id of [...(cooked?.blast_furnace ?? []), ...(cooked?.smoker ?? [])]) {
        expect(cooked?.furnace, id).toContain(id);
      }
      expect(cooked?.furnace).toContain('minecraft:redstone_ore');
    }
  });

  it('carries a row for every Java command root, 47 of them with a Bedrock root', async () => {
    for (const target of targets) {
      const { commands } = await factsOf(target);
      const tree = (await vendoredOf(target.id, 'mcmetaCommands')) as {
        children: Record<string, unknown>;
      };
      const roots = Object.keys(tree.children).sort();
      const rows = new Map(commands.rows.map((row) => [row.java, row]));
      for (const root of roots) expect(rows.has(root), `${target.id} ${root}`).toBe(true);
      const carried = roots.filter((root) => rows.get(root)?.bedrock !== null);
      expect(carried).toHaveLength(47);
      for (const root of carried) {
        const bedrock = rows.get(root)?.bedrock as string;
        expect(commands.roots, root).toContain(bedrock);
      }
      for (const row of commands.rows) {
        if (row.bedrock === null) expect(row.reason, row.java).toBe('no-command');
      }
    }
  });

  it("names only Java loot, recipe, tab and language names the target's registries hold", async () => {
    for (const target of targets) {
      const facts = await factsOf(target);
      const registries = (await vendoredOf(target.id, 'mcmetaRegistries')) as Record<
        string,
        string[]
      >;
      const has = (registry: string, id: string): boolean =>
        (registries[registry] ?? []).includes(id.replace(/^minecraft:/, ''));
      for (const id of [...Object.keys(facts.loot.functions)]) {
        expect(has('loot_function_type', id), id).toBe(true);
      }
      for (const id of [...Object.keys(facts.loot.conditions), ...facts.loot.dropped]) {
        expect(has('loot_condition_type', id), id).toBe(true);
      }
      for (const id of facts.loot.withoutTwin) {
        expect(has('loot_function_type', id) || has('loot_condition_type', id), id).toBe(true);
      }
      for (const id of Object.keys(facts.recipes.types)) {
        expect(has('recipe_serializer', id), id).toBe(true);
      }
      for (const tab of [...Object.keys(facts.blocks.tabs), ...Object.keys(facts.items.tabs)]) {
        expect(has('creative_mode_tab', tab), tab).toBe(true);
      }
      for (const locale of Object.keys(facts.languages.fromJava)) {
        expect(has('lang', locale), locale).toBe(true);
      }
      expect(Object.keys(facts.languages.fromJava)).toHaveLength(29);
      expect(sorted(Object.values(facts.languages.fromJava))).toEqual(facts.languages.codes);
      for (const category of [...Object.values(facts.blocks.tabs)]) {
        expect(facts.blocks.menuCategories).toContain(category);
      }
    }
  });

  it("lists on mc-26.4 exactly B1300's names Bedrock has only from 1.26.70, and none on mc-26.3", async () => {
    const counts = JSON.parse(await readFile(COUNTS, 'utf8')) as {
      names: { mc26_4BlocksOnlyIn1_26_70: string[]; mc26_4ItemsOnlyIn1_26_70: string[] };
    };
    const byId = new Map(targets.map((target) => [target.id, target]));
    const newer = await factsOf(byId.get('mc-26.4') as Target);
    expect(newer.notInPairedVersion.blocks).toEqual(
      counts.names.mc26_4BlocksOnlyIn1_26_70.map((name) => `minecraft:${name}`),
    );
    expect(newer.notInPairedVersion.items).toEqual(
      counts.names.mc26_4ItemsOnlyIn1_26_70.map((name) => `minecraft:${name}`),
    );
    expect(newer.notInPairedVersion.version).toMatch(/^1\.\d+\.\d+$/);
    const older = await factsOf(byId.get('mc-26.3') as Target);
    expect(older.notInPairedVersion).toEqual({ version: null, blocks: [], items: [] });
  });

  it('writes the identifier rules and the add-on layout B1300 found', async () => {
    for (const target of targets) {
      const { identifiers, paths } = await factsOf(target);
      const pattern = new RegExp(identifiers.pattern);
      expect(pattern.test('ruby_block_2')).toBe(true);
      for (const character of identifiers.replaced) {
        expect(pattern.test(`a${character}b`), character).toBe(false);
      }
      expect(pattern.test(identifiers.replacement)).toBe(true);
      expect(identifiers.reserved).toContain('minecraft');
      expect(paths.addonLayout).toBe('mcpacks');
      expect(paths.behaviour.tickList.startsWith(`${paths.behaviour.functions}/`)).toBe(true);
    }
  });

  it("gives a reader's names that agree with the add-on's own (ADR 0151 R4)", async () => {
    for (const target of targets) {
      const facts = await factsOf(target);
      const reading = facts.reading;
      expect(reading, target.id).toBeDefined();
      if (reading === undefined) continue;
      // Both packs the add-on writes read back as what they are.
      expect(reading.moduleTypes[facts.manifest.modules.resources]).toBe('resources');
      expect(reading.moduleTypes[facts.manifest.modules.behaviour]).toBe('behaviour');
      // Java plays a form Bedrock plays too, and Java's picture form is one Bedrock holds.
      for (const form of reading.javaSoundForms) expect(facts.sounds.fileForms).toContain(form);
      expect(reading.pictureForms).toContain(reading.javaPictureForm);
      // One Java folder a picture folder of the add-on, each a single folder name.
      expect(Object.keys(reading.pictureFolders).sort()).toEqual(
        Object.keys(facts.paths.resources)
          .filter((key) => key.endsWith('Textures'))
          .sort(),
      );
      for (const folder of Object.values(reading.pictureFolders)) {
        expect(folder).toMatch(/^[a-z_]+$/);
      }
      // A Java key form for each thing form of the Bedrock keys, each naming both id parts.
      for (const key of ['block', 'item', 'entity', 'spawnEgg'] as const) {
        expect(facts.languages.keys[key]).toContain('<identifier>');
        expect(reading.javaKeys[key]).toContain('<namespace>');
        expect(reading.javaKeys[key]).toContain('<path>');
      }
      expect(reading.langComment.length).toBeGreaterThan(0);
    }
  });
});
