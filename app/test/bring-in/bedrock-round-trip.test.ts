/**
 * The round trip of MSM's own add-on (ADR 0155 D16 and its 2026-12-12 amendment, B1318): MSM's
 * Bedrock sample (`fixtures/sample-bedrock-addon`) exported on each built-in target with
 * `@msm/exporters/bedrock-addon` (gathered as `tools/check-bedrock-addon` gathers it), the
 * `.mcaddon` opened and read by the bring-in process's jobs (B1260's reader in `@msm/interop`),
 * and placed by `renderer/src/bring-in/bedrock/places.ts`. Every picture and sound the export
 * wrote is found at the path it wrote, each picture comes back at the sample's own picture path
 * with equal pixels (and its animation with its frame time), each sound with equal bytes, each
 * sound event under its own name, and every language line back as the Java line it came from.
 *
 * Two names cannot make the trip, and are pinned here rather than fixed (see the last test):
 * Bedrock's identifiers take no `/` or `.` (ADR 0155 A8), so a Java id's `/` comes back as `_` in
 * a language key; and the export writes a sound event's `/` as `.` (D10), so `ns:a/b` comes back
 * as `ns:a.b`. MSM's own files only: no listing of Minecraft's is given (`listing: null`).
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  createMemoryFileSystem,
  type ElementKindRegistry,
  loadProject,
  lowerProjectAsync,
} from '@msm/core';
import type {
  BedrockAddonInput,
  BedrockAddonOutput,
  BedrockAddonResult,
} from '@msm/exporters/bedrock-addon';
import { build } from '@msm/exporters/bedrock-addon';
import {
  type BedrockLang,
  bedrockPackFile,
  readBedrockFlipbooks,
  readBedrockLangBytes,
  readBedrockSoundDefinitions,
  readBedrockTextureList,
} from '@msm/interop';
import type { BedrockAddonFacts, Element, Json, TargetFacts } from '@msm/plugin-api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type BringInJobs, createBringInJobs } from '../../src/main/bring-in/jobs';
import { decodePng } from '../../src/main/copy-building/png';
import {
  type BedrockPackRead,
  type BedrockPlan,
  bedrockFilesToRead,
  placeBedrockPacks,
} from '../../src/renderer/src/bring-in/bedrock/places';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import type { BringInOpened } from '../../src/shared/bring-in';

/** The sample's namespace. */
const NS = 'msm_sample_bedrock';
/** The new mod's namespace a brought-in pack takes (unused for MSM's own names). */
const NEW_NS = 'msm_brought_in';
/** The description and MSM version the sample's goldens are made with. */
const DESCRIPTION = "MSM's own sample of everything an add-on carries.";
const MSM_VERSION = '1.5.32';
const TARGETS = ['mc-26.3', 'mc-26.4'] as const;

/** `tools/check-bedrock-addon`'s gatherer and sample reader, as far as this test uses them. */
interface ProjectContent {
  name: string;
  description: string;
  elements: readonly Element[];
  assets: readonly { path: string; bytes: Uint8Array }[];
}
interface CheckTool {
  gather(
    project: ProjectContent,
    addon: unknown,
    options: { output: BedrockAddonOutput; msmVersion: string },
  ): Promise<{ input: BedrockAddonInput }>;
  kindRegistry(): ElementKindRegistry;
  targetAddon(targetId: string): Promise<{ facts: BedrockAddonFacts; targetFacts: TargetFacts }>;
  readProject(folder: string, description?: string): Promise<ProjectContent>;
  SAMPLE_FOLDER: string;
}

/**
 * The check tool, loaded by its path: the app's typecheck does not reach `tools/`, which Node
 * runs as it is (its imports end in `.ts`).
 */
async function checkTool(): Promise<CheckTool> {
  const folder = new URL('../../../tools/check-bedrock-addon/', import.meta.url);
  const [gatherModule, sampleModule] = await Promise.all([
    import(/* @vite-ignore */ new URL('gather.ts', folder).href),
    import(/* @vite-ignore */ new URL('sample.ts', folder).href),
  ]);
  return { ...gatherModule, ...sampleModule } as CheckTool;
}

let temp: string;
let tool: CheckTool;
const made: BringInJobs[] = [];

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bedrock-round-trip-'));
  tool = await checkTool();
});

afterAll(async () => {
  for (const jobs of made.splice(0)) await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

/** Every file of a folder by its path relative to it. */
async function filesOf(root: string): Promise<Record<string, Uint8Array>> {
  const out: Record<string, Uint8Array> = {};
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else out[relative(root, path).split('\\').join('/')] = await readFile(path);
    }
  };
  await walk(root);
  return out;
}

/** The sample's Java language lines by locale, as the Java lowering writes them. */
async function javaLines(
  targetFacts: TargetFacts,
): Promise<Record<string, Record<string, string>>> {
  const all = await filesOf(tool.SAMPLE_FOLDER);
  const files = Object.fromEntries(
    Object.entries(all).filter(
      ([path]) =>
        path === 'msm.project.json' || path.startsWith('content/') || path.startsWith('assets/'),
    ),
  );
  const registry = tool.kindRegistry();
  const { project } = await loadProject(createMemoryFileSystem(files), registry);
  const lowered = await lowerProjectAsync(project, registry, targetFacts, {
    plugins: builtInPlugins,
  });
  const out: Record<string, Record<string, string>> = {};
  for (const file of lowered.files) {
    const match = new RegExp(`^assets/${NS}/lang/([a-z_]+)\\.json$`).exec(file.path);
    if (match === null) continue;
    const json =
      file.contents instanceof Uint8Array
        ? (JSON.parse(new TextDecoder().decode(file.contents)) as Json)
        : file.contents;
    out[match[1] as string] = json as Record<string, string>;
  }
  return out;
}

/** One target's trip: the export, what the reader opened, the plan and the read bytes. */
interface Trip {
  facts: BedrockAddonFacts;
  project: ProjectContent;
  result: BedrockAddonResult;
  opened: BringInOpened;
  plan: BedrockPlan;
  /** The resource pack's folder in what was opened. */
  resources: string;
  read(path: string): Promise<Uint8Array>;
}

/** Exports a project, opens the `.mcaddon` with the bring-in jobs and places its packs. */
async function trip(targetId: string, project: ProjectContent): Promise<Trip> {
  const addon = await tool.targetAddon(targetId);
  const { facts } = addon;
  const gathered = await tool.gather(project, addon, {
    output: 'mcaddon',
    msmVersion: MSM_VERSION,
  });
  const result = build(gathered.input);
  const archive = result.files.find((file) => file.path.endsWith(facts.paths.extensions.addon));
  if (archive === undefined) throw new Error('The export wrote no .mcaddon.');
  const path = join(temp, `${targetId}-${made.length}${facts.paths.extensions.addon}`);
  await writeFile(path, archive.bytes);

  const jobs = createBringInJobs();
  made.push(jobs);
  const answer = await jobs.run({ type: 'open', path, name: archive.path });
  if (!answer.ok) throw new Error(`The reader refused the add-on: ${answer.reason}`);
  const opened = answer.opened;
  const bedrock = opened.bedrock;
  if (bedrock === undefined) throw new Error('The reader found no Bedrock packs.');
  const read = async (file: string): Promise<Uint8Array> => {
    const [one] = await jobs.run({ type: 'read', handle: opened.handle, files: [{ path: file }] });
    if (one === undefined || !one.ok) throw new Error(`The reader could not read ${file}.`);
    return one.bytes;
  };

  // What the window reads of each pack before placing, parsed by `@msm/interop`.
  const reads: Record<string, BedrockPackRead> = {};
  const comment = facts.reading?.langComment ?? '';
  const jsonOf = (bytes: Uint8Array): never => JSON.parse(new TextDecoder().decode(bytes)) as never;
  for (const file of bedrockFilesToRead(opened.entries, bedrock, facts)) {
    const pack = bedrock.packs.find((one) => file.startsWith(one.folder));
    if (pack === undefined) continue;
    const inPack = file.slice(pack.folder.length);
    const bytes = await read(file);
    const into = reads[pack.folder] ?? {};
    reads[pack.folder] = into;
    const role = bedrockPackFile(inPack, facts, false);
    if (role.role === 'texture-list') {
      into[role.list === 'item' ? 'items' : 'terrain'] = readBedrockTextureList(
        jsonOf(bytes),
        facts,
      );
    } else if (role.role === 'flipbook-list') {
      into.flipbooks = readBedrockFlipbooks(jsonOf(bytes), facts);
    } else if (role.role === 'sound-definitions') {
      into.sounds = readBedrockSoundDefinitions(jsonOf(bytes));
    } else if (role.role === 'language') {
      const languages = (into.languages ?? {}) as Record<string, BedrockLang>;
      languages[inPack] = readBedrockLangBytes(bytes, comment);
      into.languages = languages;
    }
  }
  const plan = placeBedrockPacks({
    facts,
    entries: opened.entries,
    bedrock,
    read: reads,
    namespace: NEW_NS,
    listing: null,
  });
  const resourcesModule = facts.manifest.modules.resources;
  const resources = bedrock.packs.find((pack) => pack.moduleTypes.includes(resourcesModule));
  if (resources === undefined) throw new Error('The add-on has no resource pack.');
  return { facts, project, result, opened, plan, resources: resources.folder, read };
}

/** A picture's pixels, or a failure naming it. */
function pixelsOf(
  bytes: Uint8Array,
  name: string,
): { width: number; height: number; rgba: string } {
  const picture = decodePng(bytes);
  if (picture === null) throw new Error(`${name} is not a PNG MSM can read.`);
  return {
    width: picture.width,
    height: picture.height,
    rgba: Buffer.from(picture.pixels).toString('base64'),
  };
}

/** The resource pack's files the export copied from a project asset, by the asset's path. */
function copiedAssets(one: Trip, folder: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const origin of one.result.origins) {
    if (origin.pack !== 'resources' || !('asset' in origin.from)) continue;
    if (!origin.from.asset.startsWith(`assets/${NS}/${folder}/`)) continue;
    out.set(`${one.resources}${origin.path}`, origin.from.asset);
  }
  return out;
}

describe("the round trip of MSM's own add-on (ADR 0155 D16, B1318)", () => {
  it.each(TARGETS)(
    'every picture comes back at the sample picture path with equal pixels on %s',
    async (targetId) => {
      const project = await tool.readProject(tool.SAMPLE_FOLDER, DESCRIPTION);
      const one = await trip(targetId, project);
      const written = copiedAssets(one, 'textures');
      expect(written.size).toBeGreaterThan(10);
      const assets = new Map(project.assets.map((asset) => [asset.path, asset.bytes]));
      const placed = new Map(one.plan.pictures.map((place) => [place.from, place]));
      for (const [from, asset] of written) {
        const place = placed.get(from);
        expect(place, `${from} is placed`).toBeDefined();
        if (place === undefined) continue;
        expect(`assets/${place.namespace}/${place.assetPath}`).toBe(asset);
        expect(place.minecraft).toBe(false);
        expect(place.convert).toBe(false);
        const before = assets.get(asset);
        expect(before, `${asset} is in the sample`).toBeDefined();
        if (before === undefined) continue;
        expect(pixelsOf(await one.read(from), from)).toEqual(pixelsOf(before, asset));
      }
      // Nothing of the add-on's pictures comes back anywhere else.
      expect(one.plan.pictures.map((place) => place.from).sort()).toEqual(
        [...written.keys()].sort(),
      );

      // An animated picture's frame time comes back beside it as Java's sidecar.
      for (const [path, bytes] of assets) {
        if (!path.endsWith('.png.mcmeta')) continue;
        const sidecar = JSON.parse(new TextDecoder().decode(bytes)) as {
          animation: { frametime?: number };
        };
        const back = one.plan.animations.find(
          (animation) => `assets/${animation.namespace}/${animation.assetPath}` === path,
        );
        expect(back, `${path} comes back`).toBeDefined();
        expect(back?.json).toEqual({ animation: { frametime: sidecar.animation.frametime } });
        expect(back?.notCarried).toEqual([]);
      }
    },
  );

  it.each(TARGETS)(
    'every sound comes back at its path with its bytes, and its event under its name, on %s',
    async (targetId) => {
      const project = await tool.readProject(tool.SAMPLE_FOLDER, DESCRIPTION);
      const one = await trip(targetId, project);
      const written = copiedAssets(one, 'sounds');
      expect(written.size).toBeGreaterThan(0);
      const assets = new Map(project.assets.map((asset) => [asset.path, asset.bytes]));
      const placed = new Map(one.plan.sounds.map((place) => [place.from, place]));
      for (const [from, asset] of written) {
        const place = placed.get(from);
        expect(place, `${from} is placed`).toBeDefined();
        expect(`assets/${place?.namespace}/${place?.assetPath}`).toBe(asset);
        expect(Buffer.compare(await one.read(from), assets.get(asset) ?? new Uint8Array())).toBe(0);
      }
      expect(one.plan.sounds.map((place) => place.from).sort()).toEqual([...written.keys()].sort());

      // Each sound event of the sample's sounds element, under its own name, naming its files.
      const sounds = project.elements.find((element) => element.kind === 'minecraft:sounds');
      expect(sounds).toBeDefined();
      const events = (sounds?.data ?? {}) as Record<string, { sounds: string[] }>;
      expect(
        one.plan.soundEvents.map((event) => ({
          id: `${event.namespace}:${event.path}`,
          definition: event.definition,
        })),
      ).toEqual(
        Object.keys(events)
          .sort()
          .map((path) => ({
            id: `${NS}:${path}`,
            definition: { sounds: events[path]?.sounds },
          })),
      );
    },
  );

  it.each(TARGETS)('every language line comes back as its Java line on %s', async (targetId) => {
    const project = await tool.readProject(tool.SAMPLE_FOLDER, DESCRIPTION);
    const one = await trip(targetId, project);
    const java = await javaLines((await tool.targetAddon(targetId)).targetFacts);
    const english = java.en_us ?? {};
    expect(Object.keys(english).length).toBeGreaterThan(5);
    expect(one.plan.words.map((words) => words.locale).sort()).toEqual(Object.keys(java).sort());
    for (const words of one.plan.words) {
      const own = java[words.locale] ?? {};
      // Bedrock shows English where a language has no line (as Java does): the export writes it.
      expect(words.lines).toEqual({ ...english, ...own });
    }
    expect(one.plan.packName).toBe(`${project.name} (resources)`);
    expect(one.plan.packDescription).toBe(DESCRIPTION);
    expect(one.plan.leftOut.filter((left) => left.reason === 'own-name')).toEqual([]);
  });

  it('pins the two names Bedrock cannot carry: a path with / in a key and in a sound event', async () => {
    const sample = await tool.readProject(tool.SAMPLE_FOLDER, DESCRIPTION);
    const block = sample.elements.find((element) => element.id === `${NS}:ruby_block`);
    const sounds = sample.elements.find((element) => element.kind === 'minecraft:sounds');
    if (block === undefined || sounds === undefined) throw new Error('The sample has changed.');
    const grunt = (sounds.data as Record<string, Json>)['boar.grunt'];
    if (grunt === undefined) throw new Error('The sample has changed.');
    // Made up for this test: a block whose path has a folder, and a sound event with `/`.
    const project: ProjectContent = {
      ...sample,
      elements: sample.elements.map((element) =>
        element === sounds
          ? { ...sounds, data: { ...(sounds.data as Record<string, Json>), 'boar/snort': grunt } }
          : element,
      ),
    };
    (project.elements as Element[]).push({
      ...block,
      id: `${NS}:gems/ruby` as Element['id'],
      data: { ...(block.data as Record<string, Json>), display_name: 'Gem Ruby' },
    });
    const one = await trip('mc-26.4', project);

    // Java's key for `ns:gems/ruby` is `block.ns.gems.ruby`; Bedrock's identifier takes no `/` or
    // `.` (A8), so the add-on names it `ns:gems_ruby` and the key comes back as Bedrock named it.
    // Neither side can carry the `/`: the reader cannot tell a `_` that was a `/` from one that
    // was always there, and a brought-in pack's things take the names Bedrock gave them.
    const english = one.plan.words.find((words) => words.locale === 'en_us');
    expect(english?.lines[`block.${NS}.gems_ruby`]).toBe('Gem Ruby');
    expect(english?.lines[`block.${NS}.gems.ruby`]).toBeUndefined();

    // The export writes `ns:boar/snort` as `ns.boar.snort` (D10: Bedrock's sound events are not
    // namespaced and are written with dots), the same name as `ns:boar.snort` would have; the
    // reader gives it back as `ns:boar.snort`, a valid Java event with the same sound files.
    const snort = one.plan.soundEvents.find((event) => event.bedrockName === `${NS}.boar.snort`);
    expect(snort).toMatchObject({ namespace: NS, path: 'boar.snort' });
    expect(snort?.definition).toEqual({ sounds: (grunt as { sounds: Json }).sounds });
    expect(one.plan.soundEvents.some((event) => event.path === 'boar/snort')).toBe(false);
  });
});
