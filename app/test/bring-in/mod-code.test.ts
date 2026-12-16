/**
 * Mods: their files, their code named (ADR 0151 D10; B1250): made-up jars (a Fabric jar with two
 * Mixins, a NeoForge jar, a Quilt jar, a jar with no assets) opened by main's bring-in jobs, then
 * summed up for **What this mod does** (`modFileInfo`), their Mixins said in words
 * (`mixin-words.ts`), their loaders' lines (`loaders.ts`) and the things their files name
 * (`mod-things.ts`). Every jar, class file and word is MSM's own, written here at test time.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement, createEmptyProject, type Json, type ResourceLocation } from '@msm/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  jsonText,
  type MadeUpFiles,
  madeUpClassFile,
  madeUpNeoForgeMod,
  zipOf,
} from '../../../packages/interop/test/helpers/made-up-packs';
import { type BringInJobs, createBringInJobs } from '../../src/main/bring-in/jobs';
import {
  entryKindWords,
  loaderLine,
  modIdWords,
  modrinthSearchLink,
  needLines,
} from '../../src/renderer/src/bring-in/loaders';
import {
  classNameWords,
  mixinSentences,
  mixinTargetWords,
} from '../../src/renderer/src/bring-in/mixin-words';
import {
  DROPS_IN_CODE_WORDS,
  IN_CODE_WORDS,
  modFileInfo,
  modThingCount,
  modThings,
} from '../../src/renderer/src/bring-in/mod-things';
import type { BringInOpened } from '../../src/shared/bring-in';

let temp: string;
let jobs: BringInJobs;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-mod-code-'));
  jobs = createBringInJobs();
});

afterEach(async () => {
  await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

async function open(name: string, files: MadeUpFiles): Promise<BringInOpened> {
  const path = join(temp, name);
  await writeFile(path, zipOf(files));
  const answer = await jobs.run({ type: 'open', path, name });
  if (!answer.ok) throw new Error(`expected an opened mod, got: ${answer.reason}`);
  return answer.opened;
}

/** A made-up Fabric mod with two Mixin files: one on both sides, one on the client. */
function fabricWithTwoMixins(): MadeUpFiles {
  return {
    'fabric.mod.json': jsonText({
      schemaVersion: 1,
      id: 'msm_amber',
      version: '2.0.0',
      name: 'MSM Amber',
      authors: ['MSM'],
      contact: { sources: 'https://example.invalid/amber-src' },
      license: 'MIT',
      environment: '*',
      entrypoints: { main: ['msm.amber.Amber'], modmenu: ['msm.amber.Menu'] },
      mixins: [
        'msm_amber.mixins.json',
        { config: 'msm_amber.client.mixins.json', environment: 'client' },
      ],
      accessWidener: 'msm_amber.accesswidener',
      depends: { minecraft: '*', 'fabric-api': '*', msm_glue: '>=1' },
      jars: [{ file: 'META-INF/jars/msm-glue.jar' }],
    }),
    'msm_amber.mixins.json': jsonText({
      package: 'msm.amber.mixin',
      mixins: ['ZombieMixin', 'OtherModMixin'],
    }),
    'msm_amber.client.mixins.json': jsonText({
      package: 'msm.amber.mixin.client',
      client: ['TitleMixin'],
    }),
    'msm_amber.accesswidener': 'accessWidener v2 named\n',
    'msm/amber/Amber.class': madeUpClassFile({ name: 'msm/amber/Amber' }),
    'msm/amber/mixin/ZombieMixin.class': madeUpClassFile({
      name: 'msm/amber/mixin/ZombieMixin',
      mixinValue: ['net/minecraft/world/entity/monster/Zombie'],
    }),
    'msm/amber/mixin/OtherModMixin.class': madeUpClassFile({
      name: 'msm/amber/mixin/OtherModMixin',
      mixinTargets: ['msm.glue.GlueHelper'],
    }),
    'msm/amber/mixin/client/TitleMixin.class': madeUpClassFile({
      name: 'msm/amber/mixin/client/TitleMixin',
      mixinValue: ['net/minecraft/client/gui/screens/TitleScreen'],
    }),
    'msm/amber/settings.properties': 'amber=true\n',
    'META-INF/jars/msm-glue.jar': zipOf({ 'fabric.mod.json': jsonText({ id: 'msm_glue' }) }),
    'assets/msm_amber/lang/en_us.json': jsonText({ 'block.msm_amber.amber_ore': 'Amber ore' }),
  };
}

describe('a Fabric jar with two Mixins', () => {
  it('names its code: entry points, Mixin targets, the access widener and nested jars', async () => {
    const opened = await open('amber.jar', fabricWithTwoMixins());
    const info = modFileInfo(opened);
    if (info === null) throw new Error('expected a mod');
    expect(info.mod.meta[0]?.loader).toBe('fabric');
    expect(info.classes).toBe(4);
    expect(info.otherFiles).toBe(1);
    expect(info.nested).toEqual([{ path: 'META-INF/jars/msm-glue.jar', size: expect.any(Number) }]);
    expect(info.mod.mixins.map((config) => config.config)).toEqual([
      'msm_amber.mixins.json',
      'msm_amber.client.mixins.json',
    ]);
    const both = info.mod.mixins[0]?.classes.flatMap((each) => each.targets ?? []) ?? [];
    expect(mixinSentences(both)).toEqual([
      'Changes how zombies work',
      'Changes how another mod or a library works (its glue helper)',
    ]);
    const client = info.mod.mixins[1]?.classes.flatMap((each) => each.targets ?? []) ?? [];
    expect(mixinSentences(client)).toEqual(['Changes how the title screen works']);
    expect(loaderLine('fabric')).toBeUndefined();
  });

  it('says what it needs, the game first, with a Modrinth search for each mod', async () => {
    const opened = await open('amber.jar', fabricWithTwoMixins());
    const lines = needLines(opened.mod?.meta[0]?.depends ?? []);
    expect(lines.map((line) => [line.name, line.platform])).toEqual([
      ['Minecraft', true],
      ['Fabric API', false],
      ['Msm glue', false],
    ]);
    expect(lines[2]?.versions).toBe('>=1');
    expect(modrinthSearchLink('msm_glue')).toBe('https://modrinth.com/mods?q=msm_glue');
    expect(entryKindWords('modmenu')).toBe('For Mod Menu, when you have it');
    expect(entryKindWords('msm-own-kind')).toBe('For another mod that reads “msm-own-kind”');
  });
});

describe('other loaders', () => {
  it('reads a NeoForge jar and gives its line', async () => {
    const opened = await open('neo.jar', madeUpNeoForgeMod());
    const info = modFileInfo(opened);
    expect(info?.mod.meta.map((meta) => [meta.loader, meta.name])).toEqual([
      ['neoforge', 'MSM "Neo" Mod'],
    ]);
    expect(info?.mod.mixins).toEqual([]);
    // Play runs a NeoForge mod where its version has NeoForge (ADR 0159 D7): no line.
    expect(loaderLine('neoforge')).toBeUndefined();
    expect(loaderLine('neoforge', { mcVersion: '99.0', neoforge: 'beta' })).toBeUndefined();
    expect(loaderLine('neoforge', { mcVersion: '1.90.1' })).toBe(
      'This is a NeoForge mod: MSM shows and changes its files; NeoForge has no build for Minecraft 1.90.1 yet, so test your changes in a NeoForge game.',
    );
    expect(loaderLine('forge')).toBe(
      'This is a Forge mod: MSM shows and changes its files; Play runs Fabric and NeoForge mods only, so test your changes in a Forge game.',
    );
  });

  it('reads a Quilt jar and gives its line', async () => {
    const opened = await open('quilt.jar', {
      'quilt.mod.json': jsonText({
        schema_version: 1,
        quilt_loader: {
          group: 'msm.made_up',
          id: 'msm_quilted',
          version: '0.3.0',
          metadata: { name: 'MSM Quilted', contributors: { MSM: 'Owner' }, license: 'MIT' },
          entrypoints: { init: 'msm.quilted.Quilted' },
          depends: [{ id: 'quilt_loader', versions: '>=0.1' }, 'msm_thread'],
        },
      }),
      'msm/quilted/Quilted.class': madeUpClassFile({ name: 'msm/quilted/Quilted' }),
    });
    const meta = opened.mod?.meta[0];
    expect(meta?.loader).toBe('quilt');
    expect(loaderLine('quilt')).toContain('This is a Quilt mod');
    expect(needLines(meta?.depends ?? []).map((line) => line.name)).toEqual([
      'Quilt Loader',
      'Msm thread',
    ]);
    expect(entryKindWords('init')).toBe(
      'When the game starts, on players’ computers and on servers',
    );
  });

  it('reads a jar with no assets or data: its code only', async () => {
    const opened = await open('bare.jar', {
      'fabric.mod.json': jsonText({ schemaVersion: 1, id: 'msm_bare', version: '1.0.0' }),
      'msm/bare/Bare.class': madeUpClassFile({ name: 'msm/bare/Bare' }),
    });
    const info = modFileInfo(opened);
    expect(info?.classes).toBe(1);
    expect(info?.nested).toEqual([]);
    expect(info?.otherFiles).toBe(0);
    const project = createEmptyProject('Bare', { targets: [], plugins: [] });
    expect(modThingCount(modThings(project, ['msm_bare']))).toBe(0);
  });

  it('answers null for a pack', () => {
    expect(modFileInfo({ mod: null, entries: [] })).toBeNull();
  });
});

describe('Mixin targets in words', () => {
  it('says a known class, an unknown one by its suffix or name, a numbered one and another mod’s', () => {
    expect(mixinTargetWords('net.minecraft.world.level.Level').sentence).toBe(
      'Changes how the world works',
    );
    expect(mixinTargetWords('net.minecraft.world.entity.monster.Zombie$Goal').sentence).toBe(
      'Changes how zombies work',
    );
    expect(mixinTargetWords('net.minecraft.world.level.block.AmethystClusterBlock').sentence).toBe(
      'Changes how amethyst cluster blocks work',
    );
    expect(mixinTargetWords('net.minecraft.client.gui.screens.ShareToLanScreen').sentence).toBe(
      'Changes the share to lan screen',
    );
    expect(mixinTargetWords('net.minecraft.util.RandomSource').sentence).toBe(
      'Changes Minecraft’s random source',
    );
    expect(mixinTargetWords('net.minecraft.class_1234')).toEqual({
      sentence: 'Changes a part of Minecraft',
      kind: 'numbered',
      known: false,
    });
    expect(mixinTargetWords('msm.other.Thing').kind).toBe('other');
    expect(classNameWords('HTTPServerThing')).toBe('http server thing');
  });

  it('says several Mixins on one class once', () => {
    expect(
      mixinSentences([
        'net.minecraft.world.entity.monster.Zombie',
        'net.minecraft.world.entity.monster.Zombie$Inner',
        'net.minecraft.world.entity.animal.Pig',
      ]),
    ).toEqual(['Changes how zombies work', 'Changes how pigs work']);
  });
});

describe('the things a mod’s files name', () => {
  const el = (id: string, kind: string, data: Json) =>
    createElement({
      id: id as ResourceLocation,
      kind,
      data,
      now: () => '2026-12-11T00:00:00.000Z',
    });

  function madeUpProject() {
    const project = createEmptyProject('Amber', { targets: [], plugins: [] });
    project.namespaces = [
      {
        name: 'amber',
        elements: [
          el('amber:amber_ore', 'minecraft:block_definition', { variants: {} }),
          el('amber:amber_ore', 'minecraft:item_definition', { model: {} }),
          el('amber:blocks/amber_ore', 'minecraft:loot_table', {
            pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'amber:amber' }] }],
          }),
          el('amber:amber_ore', 'minecraft:recipe', {
            type: 'minecraft:crafting_shaped',
            result: { id: 'amber:amber_ore', count: 1 },
          }),
          el('amber:glass', 'minecraft:block_definition', { variants: {} }),
          el('amber:en_us', 'minecraft:lang', {
            'block.amber.amber_ore': 'Amber ore',
            'item.amber.amber': 'Amber',
            'item.amber.amber.tooltip': 'Shiny',
            'entity.amber.moth': 'Moth',
          }),
        ],
        assets: [
          { path: 'textures/entity/moth.png' },
          { path: 'textures/entity/moth_red.png' },
          { path: 'textures/entity/beetle/beetle.png' },
        ],
      },
      {
        name: 'c',
        elements: [el('c:ores', 'minecraft:tag/item', { values: ['amber:amber_ore'] })],
        assets: [],
      },
    ] as typeof project.namespaces;
    return project;
  }

  it('names blocks, items and mobs with what each file says and what is in their code', () => {
    const things = modThings(madeUpProject(), ['amber', 'c']);
    const ore = things.blocks.find((thing) => thing.name === 'Amber ore');
    expect(ore?.facts.map((fact) => fact.sentence)).toEqual([
      'Its look in the world: a block state.',
      'Its look in your hand: an item definition.',
      'It drops Amber.',
      'Made by 1 recipe.',
      'In the list Ores.',
    ]);
    expect(ore?.facts[0]?.open).toEqual([
      { id: 'amber:amber_ore', kind: 'minecraft:block_definition' },
    ]);
    expect(ore?.inCode).toBe(IN_CODE_WORDS.block);
    const glass = things.blocks.find((thing) => thing.id === 'amber:glass');
    expect(glass?.facts.map((fact) => fact.sentence)).toContain(DROPS_IN_CODE_WORDS);
    // An item named only in the language: everything about it is set in its code.
    expect(things.items.map((thing) => [thing.name, thing.facts.length])).toEqual([['Amber', 0]]);
    // `moth_red` is a picture of the moth; the beetle is named by its picture folder alone.
    expect(things.mobs.map((thing) => thing.name)).toEqual(['Beetle', 'Moth']);
    expect(things.mobs[1]?.facts.map((fact) => fact.sentence)).toEqual([
      'It has 2 pictures.',
      DROPS_IN_CODE_WORDS,
    ]);
    expect(modIdWords('fabric-api')).toBe('Fabric API');
  });
});
