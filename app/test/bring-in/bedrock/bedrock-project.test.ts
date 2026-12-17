/**
 * A Bedrock pack brought into a Bedrock project (ADR 0160 D4, amending R-h for Bedrock projects
 * only; B1439): MSM's own made-up packs read and placed for a Bedrock project, where a behaviour
 * pack's files and a resource pack's own files come in whole as Bedrock files of your own (a
 * structure by the kept route), a file the add-on would not take is left out with the export's
 * words, the record comes from the manifests and the new mod is a Bedrock project; and the same
 * pack for a Java mod, which keeps R-h. Nothing of anyone else's.
 */

import { ElementKindRegistry } from '@msm/core';
import { EDITION_SETTING } from '@msm/core/edition';
import { readRecord } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  MADE_UP_UUIDS,
  madeUpBedrockBehaviourPack,
  madeUpBedrockManifest,
  madeUpBedrockResourcePack,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import {
  BEDROCK_FILE_KIND,
  BEDROCK_JAVA_MOD_WORDS,
  BEDROCK_NOT_READ_WORDS,
  type BedrockReviewSource,
  bedrockProjectSettings,
  bedrockReviewParts,
  ownFileId,
  planForEdition,
} from '../../../src/renderer/src/bring-in/bedrock/bring-in-plan';
import { BEDROCK_OTHER_PICTURE_WORDS } from '../../../src/renderer/src/bring-in/bedrock/places';
import {
  BEDROCK_BEHAVIOUR_WORDS,
  BEDROCK_LEFT_OUT_WORDS,
  BEDROCK_OWN_TITLE,
  BEDROCK_OWN_WORDS,
} from '../../../src/renderer/src/bring-in/bedrock/report';
import type {
  AssetOutcome,
  BringInPlan,
  ElementOutcome,
  LeftOutOutcome,
} from '../../../src/renderer/src/bring-in/map';
import { newModFiles } from '../../../src/renderer/src/bring-in/write';
import { BEDROCK_EXPORT_RECORD_SETTING } from '../../../src/shared/bedrock-export';
import { defaultTargetId, KINDS, TARGETS } from '../fixture';
import { newModPlugins } from '../write-session';
import { addonFacts } from './facts';
import { openedBedrockPack } from './opened';

/** The review's source for a mod of `edition` (absent: the dialog's own default). */
async function source(
  edition?: BedrockReviewSource['edition'],
  newUuid?: () => string,
): Promise<BedrockReviewSource> {
  const facts = await addonFacts();
  return {
    kinds: KINDS,
    targets: TARGETS,
    defaultTargetId,
    loadBedrockFacts: async () => facts,
    loadListing: async () => null,
    ...(edition === undefined ? {} : { edition }),
    ...(newUuid === undefined ? {} : { newUuid }),
  };
}

const elements = (plan: BringInPlan): ElementOutcome[] =>
  plan.files.filter((file): file is ElementOutcome => file.outcome === 'element');
const ownElements = (plan: BringInPlan): ElementOutcome[] =>
  elements(plan).filter((file) => file.kindId === BEDROCK_FILE_KIND);
const assets = (plan: BringInPlan): AssetOutcome[] =>
  plan.files.filter((file): file is AssetOutcome => file.outcome === 'asset');

/** A made-up structure's bytes: MSM's own, not a real structure (only its place is checked). */
const MADE_UP_STRUCTURE = Uint8Array.from([0x0a, 0x00, 0x00, 0x00, 0x4d, 0x53, 0x4d]);

/** The made-up behaviour pack with a structure, a trade list, a broken file and Minecraft's own. */
function rulesPack(facts: BedrockAddonFacts): Record<string, string | Uint8Array> {
  const b = facts.paths.behaviour;
  return {
    ...madeUpBedrockBehaviourPack(facts),
    [`${b.structures}/msm_made_up/hut${facts.paths.extensions.structure}`]: MADE_UP_STRUCTURE,
    'trading/msm_made_up/trades.json': '{\n  "tiers": []\n}\n',
    [`${b.items}/not_text.json`]: Uint8Array.from([0xff, 0xfe, 0x7b, 0x7d]),
    [`${b.blocks}/stone.json`]: JSON.stringify({
      'minecraft:block': { description: { identifier: 'minecraft:stone' } },
    }),
  };
}

/** The made-up add-on: its resource pack and its behaviour pack, each in a `.mcpack` folder. */
async function addon() {
  const facts = await addonFacts();
  const ending = facts.paths.extensions.pack;
  const pack = openedBedrockPack(
    'Made-up add-on.mcaddon',
    {
      [`Looks${ending}/`]: madeUpBedrockResourcePack(facts),
      [`Rules${ending}/`]: rulesPack(facts) as never,
    },
    facts,
  );
  return { facts, pack, looks: `Looks${ending}/`, rules: `Rules${ending}/` };
}

describe('a Bedrock pack brought into a Bedrock project (ADR 0160 D4)', () => {
  it('takes a behaviour pack’s files whole as Bedrock files of your own, byte for byte', async () => {
    const { facts, pack, rules } = await addon();
    const { plan, bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source());
    expect(bedrock.plan.edition).toBe('bedrock');
    const own = ownElements(plan);
    const fromRules = own.filter((file) => file.path.startsWith(rules));
    const b = facts.paths.behaviour;
    expect(fromRules.map((file) => (file.data as { path: string }).path).sort()).toEqual(
      [
        `${b.blocks}/soft_stone.json`,
        `${b.entities}/critter.json`,
        `${b.functions}/hello.mcfunction`,
        `${b.items}/soft_lump.json`,
        'trading/msm_made_up/trades.json',
      ].sort(),
    );
    for (const file of own) {
      const data = file.data as { pack: string; path: string; text: string };
      const bytes = pack.files.get(file.path);
      expect(new TextEncoder().encode(data.text), file.path).toEqual(bytes);
      expect(file.packPath).toBe(data.path);
      expect(file.id.startsWith(`${plan.mainNamespace}:`)).toBe(true);
    }
    expect(fromRules.every((file) => (file.data as { pack: string }).pack === 'behaviour')).toBe(
      true,
    );
  });

  it('keeps a structure by the kept route and a resource pack’s own files and lists whole', async () => {
    const { facts, pack, looks, rules } = await addon();
    const { plan } = await bedrockReviewParts(pack.opened, pack.read, await source());
    const structure = `${facts.paths.behaviour.structures}/msm_made_up/hut${facts.paths.extensions.structure}`;
    const kept = assets(plan).filter((file) => file.assetPath.startsWith('kept/bedrock/'));
    expect(kept).toEqual([
      expect.objectContaining({
        path: `${rules}${structure}`,
        namespace: plan.mainNamespace,
        assetPath: `kept/bedrock/behaviour/${structure}`,
        role: 'file',
      }),
    ]);
    // The picture and sound lists come in whole too, so the add-on merges its own with them.
    const r = facts.paths.resources;
    const lists = ownElements(plan)
      .filter((file) => file.path.startsWith(looks))
      .map((file) => (file.data as { path: string }).path);
    expect(lists).toEqual(
      expect.arrayContaining([r.terrainTextureList, r.itemTextureList, r.flipbookList]),
    );
    expect(ownElements(plan).every((file) => (file.data as { pack: string }).pack !== '')).toBe(
      true,
    );
  });

  it('leaves out what the add-on would refuse, with the export’s words', async () => {
    const { facts, pack, rules } = await addon();
    const { bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source());
    const left = new Map(bedrock.plan.leftOut.map((line) => [line.from, line]));
    const scripts = `${rules}${facts.reading?.behaviourFolders.scripts}/main.js`;
    expect(left.get(scripts)).toMatchObject({ reason: 'own-file' });
    expect(left.get(scripts)?.detail).toContain('does not put files of this folder');
    expect(left.get(`${rules}${facts.paths.behaviour.items}/not_text.json`)).toMatchObject({
      reason: 'not-text',
    });
    const stone = left.get(`${rules}${facts.paths.behaviour.blocks}/stone.json`);
    expect(stone).toMatchObject({ reason: 'own-file' });
    expect(stone?.detail).toContain('minecraft:stone');
    // The review says each in the export's words.
    const leftOut = bedrock.report.groups.find((group) => group.id === 'left-out');
    expect(leftOut?.lines).toEqual(
      expect.arrayContaining([
        { name: 'main', detail: left.get(scripts)?.detail },
        { name: 'not text', detail: BEDROCK_LEFT_OUT_WORDS['not-text'] },
      ]),
    );
  });

  it('says what comes in for a Bedrock project, and for a Java mod as before', async () => {
    const { pack } = await addon();
    const forBedrock = await bedrockReviewParts(pack.opened, pack.read, await source('bedrock'));
    const own = forBedrock.bedrock.report.groups.find((group) => group.id === 'own');
    expect(own).toMatchObject({ title: BEDROCK_OWN_TITLE, note: BEDROCK_OWN_WORDS });
    expect(own?.lines).toEqual(
      expect.arrayContaining([
        { name: 'Blocks', detail: '1 file' },
        { name: 'Structures', detail: '1 file' },
        { name: 'Other files', detail: '1 file' },
        { name: 'Resource pack files', detail: '5 files' },
      ]),
    );
    expect(forBedrock.bedrock.report.groups.some((group) => group.id === 'behaviour')).toBe(false);
    expect(forBedrock.bedrock.report.summary).toContain('11 Bedrock files of your own');

    const forJava = await bedrockReviewParts(pack.opened, pack.read, await source('java'));
    expect(forJava.bedrock.plan.own).toEqual([]);
    expect(forJava.bedrock.plan.record).toBeNull();
    expect(ownElements(forJava.plan)).toEqual([]);
    const behaviour = forJava.bedrock.report.groups.find((group) => group.id === 'behaviour');
    expect(behaviour?.note).toBe(BEDROCK_BEHAVIOUR_WORDS);
    expect(forJava.bedrock.report.groups.some((group) => group.id === 'own')).toBe(false);
    expect(forJava.bedrock.report.summary).not.toContain('Bedrock files');
  });

  it('says a picture outside the picture folders does not go yet, in a Bedrock project only', async () => {
    const facts = await addonFacts();
    const files = {
      ...madeUpBedrockResourcePack(facts),
      'textures/ui/msm_button.png': new Uint8Array([1, 2, 3]),
    };
    const pack = openedBedrockPack('Looks.mcpack', { '': files as never }, facts);
    const bedrock = (await bedrockReviewParts(pack.opened, pack.read, await source())).bedrock;
    expect(bedrock.plan.leftOut).toContainEqual({
      from: 'textures/ui/msm_button.png',
      reason: 'own-file',
      detail: BEDROCK_OTHER_PICTURE_WORDS,
    });
    const java = (await bedrockReviewParts(pack.opened, pack.read, await source('java'))).bedrock;
    expect(java.plan.leftOut).toContainEqual({
      from: 'textures/ui/msm_button.png',
      reason: 'bedrock-only',
    });
  });

  it('says a file it could not read in the window’s words', async () => {
    const { pack, rules, facts } = await addon();
    const broken = `${rules}${facts.paths.behaviour.functions}/hello.mcfunction`;
    const read = async (path: string) => {
      if (path === broken) throw new Error('gone');
      return pack.read(path);
    };
    const { bedrock } = await bedrockReviewParts(pack.opened, read, await source());
    expect(bedrock.plan.leftOut).toContainEqual({
      from: broken,
      reason: 'own-file',
      detail: BEDROCK_NOT_READ_WORDS,
    });
    expect(bedrock.plan.own.some((own) => own.from === broken)).toBe(false);
  });
});

describe('the record and the new mod of a Bedrock project (ADR 0160 D4, BPQ5)', () => {
  it('reads the record from the manifests and makes the new mod a Bedrock project', async () => {
    const { pack } = await addon();
    const { plan, bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source());
    expect(bedrock.plan.record).toEqual({
      uuids: {
        behaviour: MADE_UP_UUIDS.behaviour,
        behaviourData: MADE_UP_UUIDS.behaviourModule,
        resources: MADE_UP_UUIDS.resources,
        resourcesModule: MADE_UP_UUIDS.resourcesModule,
      },
      version: [1, 2, 3],
    });
    const settings = bedrockProjectSettings(bedrock);
    expect(settings?.[EDITION_SETTING]).toBe('bedrock');
    // The exporter reads the setting as the record of an earlier export.
    expect(readRecord(settings?.[BEDROCK_EXPORT_RECORD_SETTING])).toEqual(bedrock.plan.record);

    const registry = new ElementKindRegistry();
    for (const kind of KINDS) registry.register(kind);
    const laid = newModFiles({
      plan,
      name: 'Made-up add-on',
      folderName: 'Made-up add-on',
      registry,
      plugins: newModPlugins(),
      source: null,
      ...(settings === undefined ? {} : { settings }),
    });
    expect(laid.project.settings).toEqual(settings);
    const projectFile = laid.files.find((file) => file.path === 'msm.project.json');
    expect(JSON.parse(projectFile?.text ?? '{}').settings).toEqual(settings);
    // Each file of your own is an element file of its kind's folder; the structure is copied.
    const ownFiles = laid.files.filter((file) => file.path.includes('/bedrock_file/'));
    expect(ownFiles).toHaveLength(ownElements(plan).length);
    expect(laid.copies.some((copy) => copy.to.includes('/kept/bedrock/behaviour/'))).toBe(true);
    expect(laid.notWritten).toEqual([]);
  });

  it('gives a pack the add-on lacks new UUIDs, and takes the higher version', async () => {
    const facts = await addonFacts();
    const behaviour = madeUpBedrockBehaviourPack(facts);
    const manifest = JSON.parse(
      (behaviour[facts.paths.manifest] as string).replace(/^\/\/.*\n/, ''),
    );
    manifest.header.version = [2, 0, 7];
    const pack = openedBedrockPack(
      'Rules.mcpack',
      { '': { ...behaviour, [facts.paths.manifest]: JSON.stringify(manifest) } },
      facts,
    );
    let n = 0;
    const made = () => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${n++}`;
    const { bedrock } = await bedrockReviewParts(
      pack.opened,
      pack.read,
      await source(undefined, made),
    );
    expect(bedrock.plan.record).toEqual({
      uuids: {
        behaviour: MADE_UP_UUIDS.behaviour,
        behaviourData: MADE_UP_UUIDS.behaviourModule,
        resources: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0',
        resourcesModule: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      },
      version: [2, 0, 7],
    });
  });

  it('keeps no record when the manifests give no UUIDs, and none for a Java mod', async () => {
    const facts = await addonFacts();
    const behaviour = madeUpBedrockBehaviourPack(facts);
    const manifest = madeUpBedrockManifest(facts, 'behaviour').replace(
      MADE_UP_UUIDS.behaviour,
      'not-a-uuid',
    );
    const pack = openedBedrockPack(
      'Rules.mcpack',
      { '': { ...behaviour, [facts.paths.manifest]: manifest } },
      facts,
    );
    const { bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source());
    expect(bedrock.plan.record).toBeNull();
    expect(bedrockProjectSettings(bedrock)).toEqual({ [EDITION_SETTING]: 'bedrock' });
    const java = await bedrockReviewParts(pack.opened, pack.read, await source('java'));
    expect(bedrockProjectSettings(java.bedrock)).toBeUndefined();
    expect(bedrockProjectSettings(undefined)).toBeUndefined();
  });
});

describe('Add to my open mod by its edition (ADR 0160 D4, R-h)', () => {
  it('lists and leaves out the files taken whole for a Java mod, and keeps them for the others', async () => {
    const { pack } = await addon();
    const { plan } = await bedrockReviewParts(pack.opened, pack.read, await source());
    const taken = plan.files.filter(
      (file) =>
        (file.outcome === 'element' && file.kindId === BEDROCK_FILE_KIND) ||
        (file.outcome === 'asset' && file.assetPath.startsWith('kept/bedrock/')),
    );
    expect(taken.length).toBeGreaterThan(5);
    const java = planForEdition(plan, 'java');
    const left = java.files.filter((file): file is LeftOutOutcome => file.outcome === 'left-out');
    expect(left.map((file) => file.path).sort()).toEqual(taken.map((file) => file.path).sort());
    expect(new Set(left.map((file) => file.reason.words))).toEqual(
      new Set([BEDROCK_JAVA_MOD_WORDS]),
    );
    // Everything else as it was: pictures, sounds, words and the pack settings.
    expect(java.files.filter((file) => file.outcome !== 'left-out')).toEqual(
      plan.files.filter((file) => !taken.includes(file)),
    );
    expect(planForEdition(plan, 'bedrock')).toBe(plan);
    expect(planForEdition(plan, 'both')).toBe(plan);
  });
});

describe('the id of a Bedrock file of your own', () => {
  it('is its path in lower case without its last ending, and never taken twice', () => {
    const taken = new Set<string>();
    expect(ownFileId('msm', 'blocks/msm/Ruby Block.json', taken)).toBe('msm:blocks/msm/ruby_block');
    expect(ownFileId('msm', 'animations/msm/boar.animation.json', taken)).toBe(
      'msm:animations/msm/boar.animation',
    );
    expect(ownFileId('msm', 'animations/msm/boar.animation.json', taken)).toBe(
      'msm:animations/msm/boar.animation_2',
    );
    expect(ownFileId('msm', 'functions/.hidden', taken)).toBe('msm:functions/.hidden');
    expect(ownFileId('msm', '', taken)).toBe('msm:file');
  });
});
