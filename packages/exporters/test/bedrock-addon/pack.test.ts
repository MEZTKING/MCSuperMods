/**
 * The packs themselves (B1303; ADR 0155 D9 as amended by A7): the manifests and their one-way
 * dependency, the record made and raised, the icons, each layout, the language lines of the
 * packs' names, and the report.
 */

import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import { decodePng, encodePng } from '../../src/bedrock-addon/icon';
import type {
  BedrockAddonPlan,
  BedrockAddonRecord,
  BedrockPart,
} from '../../src/bedrock-addon/index';
import { nextRecord, readRecord, recordJson } from '../../src/bedrock-addon/record';
import { REPORT_FILE, reportText } from '../../src/bedrock-addon/report';
import {
  blockLowering,
  element,
  fileOf,
  inputOf,
  itemLowering,
  loadAddons,
  picture,
  targetAddon,
  UUIDS,
  versionWords,
} from './helpers';

beforeAll(...loadAddons);

const decoder = new TextDecoder();
const json = (bytes: Uint8Array | undefined): unknown => JSON.parse(decoder.decode(bytes));
const quietPart: BedrockPart = () => ({ files: [], leftOut: [] });

/** The fields of a manifest the tests read. */
interface Manifest {
  format_version: number;
  header: { uuid: string; version: number[]; min_engine_version: number[]; name: string };
  modules: { type: string; uuid: string; version: number[] }[];
  dependencies?: { uuid: string; version: number[] }[];
  metadata: { authors?: string[] };
}

function packs(files: readonly { path: string; bytes: Uint8Array }[]) {
  const addon = unzipSync(fileOf(files, 'Ruby Mod.mcaddon'));
  return {
    names: Object.keys(addon).sort(),
    behaviour: unzipSync(addon['Ruby Mod behaviour.mcpack'] as Uint8Array),
    resources: unzipSync(addon['Ruby Mod resources.mcpack'] as Uint8Array),
  };
}

describe('the manifests (D9, A7)', () => {
  it('make the behaviour pack depend on the resource pack, never both ways', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, []));
    const { behaviour, resources } = packs(result.files);
    const bp = json(behaviour['manifest.json']) as Manifest;
    const rp = json(resources['manifest.json']) as Manifest;
    expect(bp.format_version).toBe(addon.facts.manifest.formatVersion);
    expect(bp.header.uuid).toBe(UUIDS.behaviour);
    expect(bp.modules).toEqual([
      {
        type: addon.facts.manifest.modules.behaviour,
        uuid: UUIDS.behaviourData,
        version: [1, 0, 0],
      },
    ]);
    expect(bp.dependencies).toEqual([{ uuid: UUIDS.resources, version: [1, 0, 0] }]);
    expect(rp.dependencies).toBeUndefined();
    expect(rp.modules[0]?.type).toBe(addon.facts.manifest.modules.resources);
    expect(bp.header.min_engine_version).toEqual([...addon.facts.minEngineVersion]);
    expect(bp.header.name).toBe(addon.facts.languages.keys.packName);
    expect(bp.metadata).toEqual({
      generated_with: { [addon.facts.manifest.generatedWith]: ['1.5.32'] },
      product_type: addon.facts.manifest.productType,
    });
  });

  it("name the authors when the pack settings' credit has some", async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, [], { authors: ['Ann', 'Bo'] }));
    const bp = json(packs(result.files).behaviour['manifest.json']) as Manifest;
    expect(bp.metadata.authors).toEqual(['Ann', 'Bo']);
  });

  it("write each pack's name and description in the language files", async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, []));
    const { behaviour, resources } = packs(result.files);
    expect(decoder.decode(behaviour['texts/en_US.lang'])).toBe(
      'pack.description=Rubies and more.\npack.name=Ruby Mod (behaviour)\n',
    );
    expect(decoder.decode(resources['texts/en_US.lang'])).toContain(
      'pack.name=Ruby Mod (resources)\n',
    );
    expect(json(resources['texts/languages.json'])).toEqual(['en_US']);
  });

  it('hand the pack lines to the words part once it is written', async () => {
    const addon = await targetAddon('plain');
    let lines: string[] = [];
    const words: BedrockPart = (_input, context) => {
      lines = context.packLines.map((line) => `${line.pack} ${line.code} ${line.key}`);
      return { files: [], leftOut: [] };
    };
    const block = blockLowering(addon.facts, 'ruby_mod:ruby_block');
    const result = build(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:ruby_block', {
          ...block,
          entries: [
            ...block.entries,
            {
              kind: 'language',
              pack: 'resources',
              code: 'de_DE',
              key: 'tile.x.name',
              text: 'Rubin',
            },
          ],
        }),
      ]),
      { parts: { words, pictures: quietPart } },
    );
    expect(lines).toContain('behaviour de_DE pack.name');
    expect(lines).toContain('resources en_US pack.description');
    expect(packs(result.files).behaviour['texts/en_US.lang']).toBeUndefined();
  });
});

describe('the record (D9)', () => {
  it('is made at version 1.0.0 on the first export, with the UUIDs given', async () => {
    const addon = await targetAddon('plain');
    const result = plan(inputOf(addon, []));
    expect(result.record).toEqual({ uuids: UUIDS, version: [1, 0, 0] });
  });

  it('is made with four different random UUIDs when none are given', () => {
    const record = nextRecord({});
    expect(new Set(Object.values(record.uuids)).size).toBe(4);
    expect(readRecord(recordJson(record))).toEqual(record);
  });

  it("raises a re-export's patch and keeps its UUIDs", async () => {
    const addon = await targetAddon('plain');
    const previous: BedrockAddonRecord = { uuids: UUIDS, version: [1, 0, 4] };
    const result = build(inputOf(addon, [], { record: previous }));
    expect(result.record).toEqual({ uuids: UUIDS, version: [1, 0, 5] });
    const bp = json(packs(result.files).behaviour['manifest.json']) as Manifest;
    expect(bp.header.version).toEqual([1, 0, 5]);
  });

  it('takes the version the user set, and new UUIDs when asked', () => {
    const previous: BedrockAddonRecord = { uuids: UUIDS, version: [1, 0, 4] };
    expect(nextRecord({ previous, version: [2, 0, 0] }).version).toEqual([2, 0, 0]);
    const renewed = nextRecord({ previous, renew: true });
    expect(renewed.uuids.behaviour).not.toBe(UUIDS.behaviour);
    expect(renewed.version).toEqual([1, 0, 5]);
  });

  it('reads back as written, with its keys sorted, and refuses what is not a record', () => {
    const record: BedrockAddonRecord = { uuids: UUIDS, version: [1, 2, 3] };
    expect(JSON.stringify(recordJson(record))).toBe(
      JSON.stringify({ uuids: { ...UUIDS }, version: [1, 2, 3] }),
    );
    expect(readRecord(recordJson(record))).toEqual(record);
    expect(
      readRecord({ uuids: { ...UUIDS, resources: UUIDS.behaviour }, version: [1, 0, 0] }),
    ).toBe(undefined);
    expect(readRecord({ uuids: UUIDS, version: [1, 0] })).toBeUndefined();
    expect(readRecord('x')).toBeUndefined();
  });
});

describe('the icons (D9, A7)', () => {
  it('make the pack picture square on a clear background, at most 256 pixels a side', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, [], { packPicture: picture(400, 200) }));
    const { behaviour, resources } = packs(result.files);
    const icon = decodePng(behaviour['pack_icon.png'] as Uint8Array);
    expect([icon.width, icon.height]).toEqual([256, 256]);
    expect(icon.pixels[3]).toBe(0);
    const middle = (128 * 256 + 128) * 4;
    expect([...icon.pixels.subarray(middle, middle + 4)]).toEqual([200, 30, 60, 255]);
    expect(resources['pack_icon.png']).toEqual(behaviour['pack_icon.png']);
  });

  it('keep a small square picture as it is', async () => {
    const addon = await targetAddon('plain');
    const small = picture(32, 32);
    const result = build(inputOf(addon, [], { packPicture: small }));
    const icon = decodePng(packs(result.files).behaviour['pack_icon.png'] as Uint8Array);
    expect([icon.width, icon.height]).toEqual([32, 32]);
  });

  it("use MSM's own icon without a pack picture, and say so when one cannot be read", async () => {
    const addon = await targetAddon('plain');
    const plain = build(inputOf(addon, []));
    const icon = decodePng(packs(plain.files).behaviour['pack_icon.png'] as Uint8Array);
    expect([icon.width, icon.height]).toEqual([64, 64]);
    expect(plain.plan.notes).toEqual([]);
    const broken = build(inputOf(addon, [], { packPicture: new Uint8Array([1, 2, 3]) }));
    expect(broken.plan.notes).toEqual([
      "The pack picture could not be read, so both packs show MSM's own icon.",
    ]);
    expect(broken.problems.map((problem) => problem.code)).toContain('bedrock.icon-unreadable');
  });

  it('reads every colour type MSM writes back the same', () => {
    const pixels = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(decodePng(encodePng({ width: 2, height: 2, pixels })).pixels).toEqual(pixels);
  });
});

describe('the layouts (A7)', () => {
  it('put two .mcpack files in one .mcaddon by default, the report beside it', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, []));
    expect(result.files.map((file) => file.path)).toEqual([REPORT_FILE, 'Ruby Mod.mcaddon']);
    expect(packs(result.files).names).toEqual([
      'Ruby Mod behaviour.mcpack',
      'Ruby Mod resources.mcpack',
    ]);
  });

  it('put pack folders in the .mcaddon when the facts say so', async () => {
    const addon = await targetAddon('plain');
    const facts = {
      ...addon.facts,
      paths: { ...addon.facts.paths, addonLayout: 'folders' as const },
    };
    const result = build(inputOf(addon, [], { facts }));
    const inside = Object.keys(unzipSync(fileOf(result.files, 'Ruby Mod.mcaddon'))).sort();
    expect(inside).toContain('Ruby Mod behaviour/manifest.json');
    expect(inside).toContain('Ruby Mod resources/pack_icon.png');
  });

  it('write two .mcpack files', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, [], { output: 'mcpacks' }));
    expect(result.files.map((file) => file.path)).toEqual([
      REPORT_FILE,
      'Ruby Mod behaviour.mcpack',
      'Ruby Mod resources.mcpack',
    ]);
    expect(Object.keys(unzipSync(fileOf(result.files, 'Ruby Mod behaviour.mcpack')))).toContain(
      'manifest.json',
    );
  });

  it('write two folders', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, [], { output: 'folders' }));
    expect(result.files.map((file) => file.path)).toEqual([
      REPORT_FILE,
      'Ruby Mod behaviour/manifest.json',
      'Ruby Mod behaviour/pack_icon.png',
      'Ruby Mod behaviour/texts/en_US.lang',
      'Ruby Mod behaviour/texts/languages.json',
      'Ruby Mod resources/manifest.json',
      'Ruby Mod resources/pack_icon.png',
      'Ruby Mod resources/texts/en_US.lang',
      'Ruby Mod resources/texts/languages.json',
    ]);
  });

  it('name the files after the project without what Windows refuses', async () => {
    const addon = await targetAddon('plain');
    const result = build(inputOf(addon, [], { projectName: 'Ruby: "Mod"?.' }));
    expect(result.files.map((file) => file.path)).toContain('Ruby Mod.mcaddon');
  });
});

describe('the report', () => {
  it('lists Goes, Goes with changes and Left out, by part and sorted, with the notes', async () => {
    const addon = await targetAddon('ahead');
    const result = build(
      inputOf(
        addon,
        [
          element('msm:item', 'ruby_mod:ruby', itemLowering(addon.facts, 'ruby_mod:ruby'), 'Ruby'),
          element(
            'msm:item',
            'ruby_mod:gems/opal',
            itemLowering(addon.facts, 'ruby_mod:gems_opal'),
            'Opal',
          ),
          element(
            'msm:block',
            'ruby_mod:ruby_block',
            blockLowering(addon.facts, 'ruby_mod:ruby_block'),
            'Block of ruby',
          ),
          {
            element: { id: 'ruby_mod:caves', kind: 'minecraft:worldgen/biome' },
            name: 'Ruby caves',
            leftOut: 'Biomes stay in Java.',
          },
        ],
        { record: { uuids: UUIDS, version: [1, 0, 2] }, packPicture: new Uint8Array([0]) },
      ),
      // The words part as a stub (B1304 wrote the real one), so its line stays in the report.
      { parts: { pictures: quietPart, words: () => undefined } },
    );
    expect(result.report).toBe(
      [
        'MSM Bedrock report',
        '',
        `Ruby Mod: add-on version 1.0.3 for Bedrock ${versionWords(addon)} or newer.`,
        '1 goes to Bedrock, 2 go with changes, 1 is left out.',
        '',
        'Goes (1)',
        '  Items (1)',
        '    Ruby',
        '',
        'Goes with changes (2)',
        '  Blocks (1)',
        '    Block of ruby',
        '      - its words: Export to Bedrock does not write words yet.',
        '  Items (1)',
        '    Opal',
        '      - its name on Bedrock: Bedrock names take no /, so each becomes _.',
        '',
        'Left out (1)',
        '  Other things (1)',
        '    Ruby caves: Biomes stay in Java.',
        '',
        'Notes',
        "  The pack picture could not be read, so both packs show MSM's own icon.",
        '',
      ].join('\n'),
    );
    expect(decoder.decode(fileOf(result.files, REPORT_FILE))).toBe(result.report);
  });
});

describe("the report's counts (B1331)", () => {
  /** A plan of so many elements going, going with changes and left out. */
  const planOf = (goes: number, changes: number, left: number): BedrockAddonPlan => {
    const elements = [
      ...Array.from({ length: goes }, () => 'goes' as const),
      ...Array.from({ length: changes }, () => 'changes' as const),
      ...Array.from({ length: left }, () => 'left-out' as const),
    ].map((status, i) => ({
      id: `demo:thing_${i}`,
      kind: 'msm:item',
      name: `demo:thing_${i}`,
      bedrockId: `demo:thing_${i}`,
      part: 'items' as const,
      status,
    }));
    const refs = (status: string) =>
      elements.filter((one) => one.status === status).map(({ id, kind }) => ({ id, kind }));
    return {
      goes: refs('goes'),
      goesWithChanges: refs('changes'),
      leftOut: [],
      elements,
      counts: {} as BedrockAddonPlan['counts'],
      shared: { pictures: 0, sounds: 0, languages: 0 },
      bedrockVersion: 'x.y',
      notes: [],
    } as unknown as BedrockAddonPlan;
  };
  const line = (plan: BedrockAddonPlan): string => reportText(plan, 'Demo').split('\n')[3] ?? '';

  it('says one in the singular and the rest in the plural', () => {
    expect(line(planOf(1, 1, 1))).toBe('1 goes to Bedrock, 1 goes with changes, 1 is left out.');
    expect(line(planOf(2, 0, 3))).toBe('2 go to Bedrock, 0 go with changes, 3 are left out.');
  });
});
