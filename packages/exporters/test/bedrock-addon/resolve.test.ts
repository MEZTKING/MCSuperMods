/**
 * The resolver of `BedrockRef`s (B1303; ADR 0155 D4, A2, A4): every kind of reference, answered
 * and unanswered, over the measured tables and the facts of both built-in targets.
 */

import { type BedrockRef, bedrockRef } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { bedrockSoundEvent } from '../../src/bedrock-addon/identifiers';
import {
  bedrockItemKey,
  createResolver,
  type ProvidedNames,
  resolveJson,
} from '../../src/bedrock-addon/resolve';
import { loadAddons, type TargetAddon, targetAddon, versionWords } from './helpers';

beforeAll(...loadAddons);

const NONE: ProvidedNames = {
  blocks: new Set(),
  items: new Set(),
  entities: new Set(),
  itemTags: new Set(),
  sounds: new Set(),
  pictures: new Set(),
  leftOut: new Set(),
};

function resolverOf(
  addon: TargetAddon,
  provided: Partial<ProvidedNames> = {},
  translate?: Parameters<typeof createResolver>[0]['translate'],
): (ref: BedrockRef) => ReturnType<ReturnType<typeof createResolver>> {
  return createResolver({
    facts: addon.facts,
    blockTables: addon.blockTables,
    itemTables: addon.itemTables,
    provided: { ...NONE, ...provided },
    ...(translate !== undefined ? { translate } : {}),
  });
}

describe('items (A4)', () => {
  it('resolve a renamed item through the measured table', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef('item', 'minecraft:cobweb'))).toEqual({
      ok: true,
      value: 'minecraft:web',
    });
  });

  it('leave out an item Bedrock has no answer for, by name', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef('item', 'minecraft:no_such_item'))).toEqual({
      ok: false,
      reason: 'missing-name',
      words: 'Bedrock has no item called minecraft:no_such_item.',
    });
  });

  it('leave out the items that reach Bedrock as nothing', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    const answer = resolve(bedrockRef('item', 'minecraft:test_block'));
    expect(answer).toMatchObject({ ok: false, reason: 'missing-name' });
  });

  it('resolve an item with a data value to its key, and its name and data apart', async () => {
    const addon = await targetAddon('plain');
    const bed = addon.itemTables.toBedrock['minecraft:red_bed'];
    expect(bed?.data).not.toBe(0);
    const resolve = resolverOf(addon);
    expect(resolve(bedrockRef('item', 'minecraft:red_bed', 'key'))).toEqual({
      ok: true,
      value: bedrockItemKey(bed as { name: string; data: number }),
    });
    expect(resolve(bedrockRef('item', 'minecraft:red_bed', 'name_with_data'))).toEqual({
      ok: true,
      value: bed?.name,
    });
    expect(resolve(bedrockRef('item', 'minecraft:red_bed', 'data'))).toEqual({
      ok: true,
      value: bed?.data,
    });
  });

  it('refuse an item with a data value in a field that takes a name only', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef('item', 'minecraft:red_bed'))).toEqual({
      ok: false,
      reason: 'data-value',
      words:
        'Bedrock names minecraft:red_bed by a name and a number, and this place takes a name only.',
    });
  });

  it('resolve a project item that goes, and name one that is left out', async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      items: new Set(['ruby_mod:ruby']),
      leftOut: new Set(['ruby_mod:sapphire']),
    });
    expect(resolve(bedrockRef('item', 'ruby_mod:ruby'))).toEqual({
      ok: true,
      value: 'ruby_mod:ruby',
    });
    expect(resolve(bedrockRef('item', 'ruby_mod:ruby', 'data'))).toEqual({ ok: true, value: 0 });
    expect(resolve(bedrockRef('item', 'ruby_mod:sapphire'))).toEqual({
      ok: false,
      reason: 'missing-name',
      words: 'It needs ruby_mod:sapphire, which does not go to Bedrock.',
    });
    expect(resolve(bedrockRef('item', 'ruby_mod:gems/opal'))).toMatchObject({
      ok: false,
      reason: 'missing-name',
    });
  });
});

describe('names only a newer Bedrock has (A2)', () => {
  it('leave out a block by name, never resolved to the stand-in the tables hold', async () => {
    const addon = await targetAddon('ahead');
    expect(addon.facts.notInPairedVersion.blocks).toContain('minecraft:snow_bricks');
    expect(addon.blockTables.toBedrock['minecraft:snow_bricks']).toBeDefined();
    const resolve = resolverOf(addon);
    expect(resolve(bedrockRef('block_state', 'minecraft:snow_bricks'))).toEqual({
      ok: false,
      reason: 'not-in-paired-version',
      words: `Bedrock ${versionWords(addon)} has no block called minecraft:snow_bricks.`,
    });
  });

  it('leave out an item by name, never resolved to the stand-in the tables hold', async () => {
    const addon = await targetAddon('ahead');
    expect(addon.itemTables.toBedrock['minecraft:snow_bricks']).toBeDefined();
    const resolve = resolverOf(addon);
    expect(resolve(bedrockRef('item', 'minecraft:snow_bricks'))).toEqual({
      ok: false,
      reason: 'not-in-paired-version',
      words: `Bedrock ${versionWords(addon)} has no item called minecraft:snow_bricks.`,
    });
    expect(resolve(bedrockRef('item', 'minecraft:music_disc_flurry'))).toMatchObject({
      ok: false,
      reason: 'not-in-paired-version',
    });
  });

  it('resolve the same names on a target whose list is empty', async () => {
    const addon = await targetAddon('plain');
    expect(addon.facts.notInPairedVersion.blocks).toEqual([]);
    const resolve = resolverOf(addon);
    expect(resolve(bedrockRef('item', 'minecraft:cobweb'))).toMatchObject({ ok: true });
  });
});

describe('block states', () => {
  it('resolve a state by its name, its states and its key', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    const ref = (as: 'name' | 'data' | 'key') =>
      resolve(bedrockRef('block_state', 'minecraft:oak_log[axis=x]', as));
    expect(ref('name')).toEqual({ ok: true, value: 'minecraft:oak_log' });
    expect(ref('data')).toEqual({ ok: true, value: { pillar_axis: 'x' } });
    expect(ref('key')).toEqual({ ok: true, value: 'minecraft:oak_log[pillar_axis=x]' });
  });

  it('resolve a state written with its default properties as the default state', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef('block_state', 'minecraft:oak_log[axis=y]', 'data'))).toEqual({
      ok: true,
      value: { pillar_axis: 'y' },
    });
  });

  it('leave out a block Bedrock has no answer for', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef('block_state', 'minecraft:no_such_block'))).toEqual({
      ok: false,
      reason: 'missing-name',
      words: 'Bedrock has no block called minecraft:no_such_block.',
    });
  });

  it('resolve a project block by name, and refuse its states in another form', async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      blocks: new Set(['ruby_mod:ruby_block']),
    });
    expect(resolve(bedrockRef('block_state', 'ruby_mod:ruby_block'))).toEqual({
      ok: true,
      value: 'ruby_mod:ruby_block',
    });
    expect(
      resolve(bedrockRef('block_state', 'ruby_mod:ruby_block[lit=true]', 'key')),
    ).toMatchObject({ ok: false, reason: 'block-state' });
  });
});

describe('biomes, mobs, effects and enchantments', () => {
  it.each([
    ['biome', 'minecraft:plains'],
    ['entity', 'minecraft:cow'],
    ['effect', 'minecraft:speed'],
    ['enchantment', 'minecraft:sharpness'],
  ] as const)('resolve %s %s by its own name', async (kind, java) => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef(kind, java))).toEqual({ ok: true, value: java });
  });

  it.each([
    ['biome', 'minecraft:the_void', 'Bedrock has no biome called minecraft:the_void.'],
    ['entity', 'minecraft:no_such_mob', 'Bedrock has no mob called minecraft:no_such_mob.'],
    ['effect', 'ruby_mod:glow', 'Bedrock has no effect called ruby_mod:glow.'],
    ['enchantment', 'ruby_mod:shine', 'Bedrock has no enchantment called ruby_mod:shine.'],
  ] as const)('leave out %s %s', async (kind, java, words) => {
    const resolve = resolverOf(await targetAddon('plain'));
    expect(resolve(bedrockRef(kind, java))).toEqual({ ok: false, reason: 'missing-name', words });
  });

  it('resolve a project mob that goes', async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      entities: new Set(['ruby_mod:ruby_golem']),
    });
    expect(resolve(bedrockRef('entity', 'ruby_mod:ruby_golem'))).toEqual({
      ok: true,
      value: 'ruby_mod:ruby_golem',
    });
  });
});

describe('item tags, pictures and sounds', () => {
  it("resolve a tool tier tag and a project's own tag, and leave out others", async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      itemTags: new Set(['ruby_mod:gems']),
    });
    expect(resolve(bedrockRef('item_tag', '#minecraft:iron_tier'))).toEqual({
      ok: true,
      value: 'minecraft:iron_tier',
    });
    expect(resolve(bedrockRef('item_tag', '#ruby_mod:gems'))).toEqual({
      ok: true,
      value: 'ruby_mod:gems',
    });
    expect(resolve(bedrockRef('item_tag', '#minecraft:logs'))).toEqual({
      ok: false,
      reason: 'missing-name',
      words: 'Bedrock has no item tag called #minecraft:logs.',
    });
  });

  it("resolve a project picture to its short name, and leave Minecraft's unchecked (EL16)", async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      pictures: new Set(['assets/ruby_mod/textures/block/ruby-block.png']),
    });
    expect(resolve(bedrockRef('picture', 'ruby_mod:block/ruby-block'))).toEqual({
      ok: true,
      value: 'ruby_mod:block_ruby_block',
    });
    expect(resolve(bedrockRef('picture', 'minecraft:block/stone'))).toMatchObject({
      ok: false,
      reason: 'not-checked',
    });
    expect(resolve(bedrockRef('picture', 'ruby_mod:block/missing'))).toMatchObject({
      ok: false,
      reason: 'missing-name',
    });
  });

  it("resolve a project sound event that goes, and leave Minecraft's unchecked", async () => {
    const resolve = resolverOf(await targetAddon('plain'), {
      sounds: new Set(['ruby_mod:block.ruby.chime', 'ruby_mod:golem/hum']),
    });
    // The same name the sounds part writes the event under (one rule, `bedrockSoundEvent`).
    expect(resolve(bedrockRef('sound', 'ruby_mod:block.ruby.chime'))).toEqual({
      ok: true,
      value: 'ruby_mod.block.ruby.chime',
    });
    expect(resolve(bedrockRef('sound', 'ruby_mod:golem/hum'))).toEqual({
      ok: true,
      value: bedrockSoundEvent('ruby_mod:golem/hum'),
    });
    expect(bedrockSoundEvent('ruby_mod:golem/hum')).toBe('ruby_mod.golem.hum');
    expect(resolve(bedrockRef('sound', 'minecraft:block.stone.break'))).toMatchObject({
      ok: false,
      reason: 'not-checked',
    });
    expect(resolve(bedrockRef('sound', 'ruby_mod:gone'))).toMatchObject({
      ok: false,
      reason: 'missing-name',
    });
  });
});

describe('function lines (D13)', () => {
  const lines = { path: 'ruby_mod:start', lines: ['say hi', 'data merge storage a:b {}'] };

  it('are left out as not yet while the translator answers nothing', async () => {
    const resolve = resolverOf(await targetAddon('plain'), {}, () => undefined);
    expect(resolve(bedrockRef('function_lines', lines))).toEqual({
      ok: false,
      reason: 'not-yet',
      words: 'Export to Bedrock does not translate functions yet.',
    });
  });

  it("resolve to the translator's lines", async () => {
    const resolve = resolverOf(await targetAddon('plain'), {}, (java) => ({
      lines: java.map((line) => line.toUpperCase()),
    }));
    expect(resolve(bedrockRef('function_lines', lines))).toEqual({
      ok: true,
      value: ['SAY HI', 'DATA MERGE STORAGE A:B {}'],
    });
  });

  it('name the first three lines that do not carry', async () => {
    const resolve = resolverOf(await targetAddon('plain'), {}, () => ({
      leftOut: [1, 2, 3, 4].map((line) => ({
        line,
        reason: 'no-command' as const,
        words: `Line ${line} has no Bedrock form.`,
      })),
    }));
    const answer = resolve(bedrockRef('function_lines', lines));
    expect(answer).toMatchObject({ ok: false, reason: 'no-command' });
    expect(answer.ok === false && answer.lines?.map((line) => line.line)).toEqual([1, 2, 3]);
  });
});

describe('references inside JSON', () => {
  it('are answered in place, the first without an answer named', async () => {
    const resolve = resolverOf(await targetAddon('plain'));
    const done = resolveJson(
      {
        a: [bedrockRef('item', 'minecraft:cobweb')],
        b: { c: bedrockRef('item', 'minecraft:nope') },
      },
      resolve,
    );
    expect(done.value).toEqual({ a: ['minecraft:web'], b: { c: null } });
    expect(done.failed?.words).toBe('Bedrock has no item called minecraft:nope.');
  });
});
