/**
 * The round trip of MSM's own add-on into a Bedrock project (ADR 0160 D4 as found, BPQ5; B1439):
 * MSM's Bedrock sample (`fixtures/sample-bedrock-addon`) exported on each built-in target with
 * Bedrock add-on facts (`@msm/exporters/bedrock-addon`, gathered as `tools/check-bedrock-addon`
 * gathers it), the `.mcaddon` opened by the bring-in process's jobs, placed for a Bedrock project
 * by the review (`bedrockReviewParts`), laid out as the new mod (`newModFiles`) and opened by
 * core's loader, then exported again from that project. The files made by elements come back as
 * Bedrock files of your own, byte for byte; the structure by the kept route; the record from the
 * manifests. Every file of the second export that is not the first's bytes is named below with
 * its reason: the report, a later MSM's `generated_with`, and three the assembler does not carry
 * yet, found here and pinned so a fix shows (G1 the lines naming a thing a file of your own
 * defines, G2 the pictures a list or mob look of your own names, G3 `tick.json`). MSM's own files
 * only: no listing of Minecraft's is given.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createMemoryFileSystem,
  type Element,
  type ElementKindRegistry,
  loadProject,
} from '@msm/core';
import {
  type BedrockAddonInput,
  type BedrockAddonOutput,
  type BedrockAddonRecord,
  build,
  readRecord,
} from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, Target, TargetFacts } from '@msm/plugin-api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type BringInJobs, createBringInJobs } from '../../src/main/bring-in/jobs';
import {
  bedrockProjectSettings,
  bedrockReviewParts,
} from '../../src/renderer/src/bring-in/bedrock/bring-in-plan';
import { newModFiles } from '../../src/renderer/src/bring-in/write';
import { BEDROCK_EXPORT_RECORD_SETTING } from '../../src/shared/bedrock-export';
import { targetsWith } from '../helpers/target-with';
import { KINDS, TARGETS } from './fixture';
import { newModPlugins } from './write-session';

/** The description and MSM version the sample's goldens are made with. */
const DESCRIPTION = "MSM's own sample of everything an add-on carries.";
const MSM_VERSION = '1.5.32';
/** An invented later MSM version, to show `generated_with` is the only manifest change. */
const LATER_MSM_VERSION = '99.0.0';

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
    options: { output: BedrockAddonOutput; msmVersion: string; record?: BedrockAddonRecord },
  ): Promise<{ input: BedrockAddonInput }>;
  kindRegistry(): ElementKindRegistry;
  targetAddon(targetId: string): Promise<{ facts: BedrockAddonFacts; targetFacts: TargetFacts }>;
  readProject(folder: string, description?: string): Promise<ProjectContent>;
  SAMPLE_FOLDER: string;
}

async function checkTool(): Promise<CheckTool> {
  const folder = new URL('../../../tools/check-bedrock-addon/', import.meta.url);
  const [gatherModule, sampleModule] = await Promise.all([
    import(/* @vite-ignore */ new URL('gather.ts', folder).href),
    import(/* @vite-ignore */ new URL('sample.ts', folder).href),
  ]);
  return { ...gatherModule, ...sampleModule } as CheckTool;
}

const TARGET_IDS = targetsWith((target: Target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);

let temp: string;
let tool: CheckTool;
const made: BringInJobs[] = [];

beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bedrock-project-round-trip-'));
  tool = await checkTool();
});

afterAll(async () => {
  for (const jobs of made.splice(0)) await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

/** The files of an export, by path. */
function filesOf(input: BedrockAddonInput): Map<string, Uint8Array> {
  return new Map(build(input).files.map((file) => [file.path, file.bytes]));
}

interface Trip {
  facts: BedrockAddonFacts;
  first: Map<string, Uint8Array>;
  project: ProjectContent;
  settings: Record<string, unknown>;
  reexport(
    msmVersion: string,
    choose?: Partial<BedrockAddonInput>,
  ): Promise<Map<string, Uint8Array>>;
}

async function trip(targetId: string): Promise<Trip> {
  const addon = await tool.targetAddon(targetId);
  const { facts } = addon;
  const sample = await tool.readProject(tool.SAMPLE_FOLDER, DESCRIPTION);
  const mcaddon = build(
    (await tool.gather(sample, addon, { output: 'mcaddon', msmVersion: MSM_VERSION })).input,
  );
  const archive = mcaddon.files.find((file) => file.path.endsWith(facts.paths.extensions.addon));
  if (archive === undefined) throw new Error('The export wrote no .mcaddon.');
  const first = filesOf(
    (await tool.gather(sample, addon, { output: 'folders', msmVersion: MSM_VERSION })).input,
  );
  const path = join(temp, `${targetId}-${made.length}${facts.paths.extensions.addon}`);
  await writeFile(path, archive.bytes);

  const jobs = createBringInJobs();
  made.push(jobs);
  const answer = await jobs.run({ type: 'open', path, name: archive.path });
  if (!answer.ok) throw new Error(`The reader refused the add-on: ${answer.reason}`);
  const opened = answer.opened;
  const read = async (file: string): Promise<Uint8Array> => {
    const [one] = await jobs.run({ type: 'read', handle: opened.handle, files: [{ path: file }] });
    if (one === undefined || !one.ok) throw new Error(`The reader could not read ${file}.`);
    return one.bytes;
  };
  const { plan, bedrock } = await bedrockReviewParts(opened, read, {
    kinds: KINDS,
    targets: TARGETS,
    defaultTargetId: targetId,
    loadBedrockFacts: async () => facts,
    loadListing: async () => null,
  });
  const registry = tool.kindRegistry();
  const settings = bedrockProjectSettings(bedrock);
  const laid = newModFiles({
    plan,
    name: sample.name,
    folderName: sample.name,
    registry,
    plugins: newModPlugins(),
    source: null,
    ...(settings === undefined ? {} : { settings }),
    now: () => '2026-12-17T00:00:00.000Z',
  });
  const files: Record<string, Uint8Array | string> = {};
  for (const file of laid.files) files[file.path] = file.text;
  for (const copy of laid.copies) files[copy.to] = await read(copy.from);
  const loaded = await loadProject(createMemoryFileSystem(files), registry);
  expect(loaded.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
  const pack = loaded.project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.kind === 'minecraft:pack_mcmeta');
  const description = (pack?.data as { pack?: { description?: string } } | undefined)?.pack
    ?.description;
  const project: ProjectContent = {
    name: loaded.project.name,
    description: description ?? '',
    elements: loaded.project.namespaces.flatMap((namespace) => namespace.elements),
    assets: Object.entries(files)
      .filter(([at]) => at.startsWith('assets/'))
      .map(([at, bytes]) => ({
        path: at,
        bytes: typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes,
      }))
      .sort((a, b) => (a.path < b.path ? -1 : 1)),
  };
  const record = readRecord(loaded.project.settings[BEDROCK_EXPORT_RECORD_SETTING]);
  return {
    facts,
    first,
    project,
    settings: loaded.project.settings,
    async reexport(msmVersion, choose = {}) {
      const gathered = await tool.gather(project, addon, {
        output: 'folders',
        msmVersion,
        ...(record === undefined ? {} : { record }),
      });
      return filesOf({ ...gathered.input, ...choose });
    },
  };
}

/** Whether two files hold the same bytes. */
function same(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
  return a !== undefined && b !== undefined && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
}

/** The paths whose bytes differ between two exports, or that only one has, sorted. */
function differences(a: Map<string, Uint8Array>, b: Map<string, Uint8Array>): string[] {
  const out = new Set<string>();
  for (const [path, bytes] of a) if (!same(bytes, b.get(path))) out.add(path);
  for (const path of b.keys()) if (!a.has(path)) out.add(path);
  return [...out].sort();
}

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

/** A manifest without `metadata.generated_with`. */
function withoutGeneratedWith(bytes: Uint8Array | undefined): unknown {
  const json = JSON.parse(text(bytes)) as { metadata?: { generated_with?: unknown } };
  delete json.metadata?.generated_with;
  return json;
}

describe('a Bedrock add-on brought into a Bedrock project and exported again (ADR 0160 D4, BPQ5)', () => {
  it.each(TARGET_IDS)(
    'brings every file made by an element back whole, and the record, on %s',
    async (targetId) => {
      const one = await trip(targetId);
      expect(one.settings['msm.edition']).toBe('bedrock');
      // The record the sample's goldens are made with, read back from the manifests.
      expect(readRecord(one.settings[BEDROCK_EXPORT_RECORD_SETTING] as never)).toEqual({
        uuids: {
          behaviour: '11111111-1111-4111-8111-111111111111',
          behaviourData: '22222222-2222-4222-8222-222222222222',
          resources: '33333333-3333-4333-8333-333333333333',
          resourcesModule: '44444444-4444-4444-8444-444444444444',
        },
        version: [1, 0, 0],
      });
      // No element of the sample comes back as its element: the add-on's files are Bedrock's.
      const kinds = new Set(one.project.elements.map((element) => element.kind));
      expect([...kinds].sort()).toEqual(
        ['minecraft:lang', 'minecraft:pack_mcmeta', 'minecraft:sounds', 'msm:bedrock_file'].sort(),
      );
      // Each file of your own is the first export's file at its place in its pack, byte for byte.
      const folderOf = (pack: string): string =>
        `${one.project.name} ${pack === 'behaviour' ? 'behaviour' : 'resources'}/`;
      const own = one.project.elements.filter((element) => element.kind === 'msm:bedrock_file');
      expect(own.length).toBeGreaterThan(25);
      for (const element of own) {
        const data = element.data as { pack: string; path: string; text: string };
        const at = `${folderOf(data.pack)}${data.path}`;
        expect(same(new TextEncoder().encode(data.text), one.first.get(at)), at).toBe(true);
      }
      // The structure by the kept route, byte for byte.
      const structures = [...one.first.keys()].filter((path) =>
        path.endsWith(one.facts.paths.extensions.structure),
      );
      expect(structures.length).toBeGreaterThan(0);
      for (const path of structures) {
        const inPack = path.slice(path.indexOf('/') + 1);
        const kept = one.project.assets.find((asset) =>
          asset.path.endsWith(`/kept/bedrock/behaviour/${inPack}`),
        );
        expect(same(kept?.bytes, one.first.get(path)), path).toBe(true);
      }
    },
  );

  it.each(TARGET_IDS)(
    'exports the same bytes again but the named differences, on %s',
    async (targetId) => {
      const one = await trip(targetId);
      const record = readRecord(one.settings[BEDROCK_EXPORT_RECORD_SETTING] as never);
      // The version the add-on came with, as the user may set it under More options.
      const again = await one.reexport(MSM_VERSION, { version: record?.version ?? [1, 0, 0] });
      const name = one.project.name;
      const paths = one.facts.paths;
      // The pictures the first export copied from the project's assets.
      const pictures = [...one.first.keys()].filter(
        (path) =>
          path.startsWith(`${name} resources/`) &&
          path.endsWith('.png') &&
          !path.endsWith(`/${paths.icon}`),
      );
      expect(pictures.length).toBeGreaterThan(10);
      const languages = [...one.first.keys()].filter(
        (path) =>
          path.startsWith(`${name} resources/${paths.texts}/`) &&
          path.endsWith(paths.extensions.lang),
      );
      expect(languages.length).toBeGreaterThan(0);
      expect(differences(one.first, again)).toEqual(
        [
          // The report names the elements and files of each export: always its own.
          'MSM Bedrock report.txt',
          // Found by this brief, for the exporter (not carried yet, each named in the report):
          // G3, `tick.json` is the add-on's own file, written only from a tag naming function
          // elements, and a file of your own may not take its place.
          `${name} behaviour/${paths.behaviour.tickList}`,
          // G1, a line naming a block, item or mob is written only when that element goes, and
          // the things are now Bedrock files of your own.
          ...languages,
          // G2, a picture is copied only when an element uses it, not when a list of your own
          // or a mob look of your own names it.
          ...pictures,
        ].sort(),
      );
      // G1 in full: only the lines naming things are missing; the pack's own lines are equal.
      for (const path of languages) {
        const first = text(one.first.get(path)).split('\n');
        const second = text(again.get(path)).split('\n');
        expect(second.filter((line) => line !== '')).toEqual(
          first.filter((line) => line.startsWith('pack.')),
        );
      }
      // G2 and G3 in full: missing, not changed.
      for (const path of [...pictures, `${name} behaviour/${paths.behaviour.tickList}`]) {
        expect(again.has(path), path).toBe(false);
      }
    },
  );

  it.each(TARGET_IDS)(
    'changes only the manifests’ generated_with for a later MSM, and raises the patch by itself, on %s',
    async (targetId) => {
      const one = await trip(targetId);
      const record = readRecord(one.settings[BEDROCK_EXPORT_RECORD_SETTING] as never);
      const later = await one.reexport(LATER_MSM_VERSION, {
        version: record?.version ?? [1, 0, 0],
      });
      const current = await one.reexport(MSM_VERSION, { version: record?.version ?? [1, 0, 0] });
      const manifests = [...one.first.keys()].filter((path) =>
        path.endsWith(`/${one.facts.paths.manifest}`),
      );
      expect(manifests).toHaveLength(2);
      for (const path of manifests) {
        expect(text(later.get(path))).not.toBe(text(one.first.get(path)));
        expect(text(later.get(path))).toContain(LATER_MSM_VERSION);
        expect(withoutGeneratedWith(later.get(path))).toEqual(
          withoutGeneratedWith(one.first.get(path)),
        );
      }
      // Every other file, the report too, is as the export with the same MSM.
      expect(differences(current, later)).toEqual([...manifests].sort());

      // Without a version chosen the export raises the patch number, as every export does
      // (ADR 0155 D9), so Bedrock takes the packs again: the only change to a manifest.
      const next = await one.reexport(MSM_VERSION);
      for (const path of manifests) {
        const header = (JSON.parse(text(next.get(path))) as { header: { version: number[] } })
          .header;
        expect(header.version).toEqual([1, 0, 1]);
      }
    },
  );
});
