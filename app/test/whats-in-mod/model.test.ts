/**
 * The model of **What this mod does** (ADR 0151 D8; B1248) over MSM's own made-up brought-in mod
 * and an MSM starter: what it adds by name and picture, what it changes of Minecraft's and of
 * other mods', recipes and drops in sentences, world generation, pictures, sounds and words,
 * kept files with their reasons, credit, and the time for 8,000 elements.
 */

import { createMemoryFileSystem, type Element, type Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  BLOCK_STATE_NOTE,
  dropSentence,
  KEPT_BEDROCK_WORDS,
  KEPT_EDITABLE_WORDS,
  type ModLine,
  recipeSentence,
  WORLDGEN_NOTE,
  whatsInModModel,
} from '../../src/renderer/src/whats-in-mod/model';
import { defaultTarget, newSession } from '../session-fixture';
import { el, largeMod, madeUpMod } from './made-up-mod';

const model = () => whatsInModModel({ project: madeUpMod(defaultTarget.id) });

function line(lines: readonly ModLine[], name: string): ModLine {
  const found = lines.find((each) => each.name === name);
  if (found === undefined)
    throw new Error(`No line "${name}" in ${lines.map((each) => each.name).join(', ')}`);
  return found;
}

describe('What this mod does: a made-up brought-in mod', () => {
  it('adds a block by its language name, opening its block state and its item look', () => {
    const blocks = model().adds.find((group) => group.key === 'blocks');
    expect(blocks?.label).toBe('Blocks');
    const log = line(blocks?.lines ?? [], 'Amber Log');
    expect(log.what).toBe('Block');
    expect(log.open).toEqual([
      { id: 'amber:amber_log', kind: 'minecraft:block_definition' },
      { id: 'amber:amber_log', kind: 'minecraft:item_definition' },
    ]);
    expect(log.picture).toBe('assets/amber/textures/block/amber_log.png');
  });

  it('adds an item with its picture, and leaves models and words out of Adds', () => {
    const built = model();
    const items = built.adds.find((group) => group.key === 'items');
    const planks = line(items?.lines ?? [], 'Amber Planks');
    expect(planks.picture).toBe('assets/amber/textures/item/amber_planks.png');
    const kinds = built.adds.flatMap((group) =>
      group.lines.flatMap((each) => each.open.map((ref) => ref.kind)),
    );
    expect(kinds).not.toContain('minecraft:model');
    expect(kinds).not.toContain('minecraft:lang');
  });

  it('names a thing from its own name, else from its id in words', () => {
    const project = madeUpMod(defaultTarget.id);
    const amber = project.namespaces.find((namespace) => namespace.name === 'amber');
    amber?.elements.push(
      el('amber:shiny_dust', 'msm:item', { display_name: 'Shiny Dust' }),
      el('amber:pale_amber', 'msm:item', {}),
    );
    const items = whatsInModModel({ project }).adds.find((group) => group.key === 'items');
    expect(items?.lines.map((each) => each.name)).toEqual([
      'Amber Planks',
      'Pale amber',
      'Shiny Dust',
    ]);
  });

  it('lists Minecraft’s files it changes, with how the game takes a block state', () => {
    const built = model();
    const hay = line(built.changesMinecraft, 'Hay block');
    expect(hay.note).toBe(BLOCK_STATE_NOTE);
    expect(hay.open).toEqual([{ id: 'minecraft:hay_block', kind: 'minecraft:block_definition' }]);
    const picture = line(built.changesMinecraft, 'Hay block side');
    expect(picture.asset).toEqual({
      namespace: 'minecraft',
      path: 'textures/block/hay_block_side.png',
    });
  });

  it('says how each change changes Minecraft’s from the session’s records', () => {
    const built = whatsInModModel({
      project: madeUpMod(defaultTarget.id),
      minecraftListed: true,
      minecraftChanges: [
        {
          packPath: 'assets/minecraft/blockstates/hay_block.json',
          how: 'replaces',
          element: 'minecraft:hay_block' as never,
        },
        {
          packPath: 'data/minecraft/tags/item/logs.json',
          how: 'adds-to',
          element: 'minecraft:logs' as never,
        },
      ],
    });
    expect(built.minecraftListed).toBe(true);
    expect(line(built.changesMinecraft, 'Hay block').sentence).toBe(
      'Used in place of Minecraft’s.',
    );
    const logs = line(built.changesMinecraft, 'Logs');
    expect(logs.sentence).toBe('Adds to Minecraft’s list.');
    expect(logs.change?.how).toBe('adds-to');
  });

  it('lists the changes for another mod by that mod', () => {
    const built = model();
    expect(built.otherMods.map((group) => group.label)).toEqual(['The mod “c”']);
    expect(built.otherMods[0]?.lines.map((each) => each.name)).toEqual(['Logs']);
  });

  it('says recipes and drops in sentences, with the mod’s own names', () => {
    const built = model();
    expect(built.recipes.map((each) => each.sentence)).toEqual([
      '4 Amber Planks from 1 Amber Log, at a crafting table.',
    ]);
    expect(built.drops.map((each) => each.sentence).sort()).toEqual([
      'A glow moth drops 0 to 2 Glowstone dust.',
      'Amber Log drops Amber Log.',
    ]);
  });

  it('counts a shaped recipe’s things by its pattern, and says a special recipe plainly', () => {
    expect(
      recipeSentence({
        type: 'minecraft:crafting_shaped',
        pattern: ['#S', '#S'],
        key: { '#': 'minecraft:oak_planks', S: '#minecraft:logs' },
        result: { id: 'minecraft:oak_door', count: 3 },
      }),
    ).toBe('3 Oak door from 2 Oak planks and 2 Logs (a group), at a crafting table.');
    expect(
      recipeSentence({
        type: 'minecraft:smelting',
        ingredient: 'minecraft:sand',
        result: { id: 'minecraft:glass' },
      }),
    ).toBe('1 Glass from 1 Sand, at a furnace.');
    expect(recipeSentence({ type: 'minecraft:crafting_special_bannerduplicate' })).toBe(
      'A recipe Minecraft works out in its own code.',
    );
    expect(dropSentence('demo:chests/hut', { pools: [] })).toBe('The hut chest holds nothing.');
  });

  it('lists its world generation with the biomes for the map', () => {
    const built = model();
    expect(built.worldgen.map((group) => group.label)).toEqual(['Biomes']);
    expect(built.biomes).toEqual([{ id: 'amber:amber_woods', kind: 'minecraft:worldgen/biome' }]);
    expect(
      line(
        built.adds.flatMap((group) => group.lines),
        'Amber Woods',
      ).what,
    ).toBe('Biome');
  });

  it('says a change to Minecraft’s land reaches new land only', () => {
    const project = madeUpMod(defaultTarget.id);
    project.namespaces
      .find((namespace) => namespace.name === 'minecraft')
      ?.elements.push(el('minecraft:plains', 'minecraft:worldgen/biome', { temperature: 0.9 }));
    const plains = line(whatsInModModel({ project }).changesMinecraft, 'Plains');
    expect(plains.note).toBe(WORLDGEN_NOTE);
  });

  it('lists pictures, sound events and words', () => {
    const built = model();
    expect(built.pictures.map((each) => each.name)).toEqual([
      'Amber log',
      'Amber log top',
      'Amber planks',
    ]);
    expect(built.sounds.map((each) => each.soundEvent)).toEqual(['amber:block.amber_log.creak']);
    expect(built.soundFiles).toBe(1);
    expect(built.words.map((each) => [each.name, each.sentence])).toEqual([
      ['English (US)', '4 lines of words.'],
    ]);
  });

  it('keeps files with their reasons, and offers Make it editable where a kind would read it', () => {
    const plain = model();
    // Without the places, a file below a namespace's own folder reads as the mod's (B1242's words).
    expect(plain.kept.map((each) => each.sentence).sort()).toEqual([
      'Read by OptiFine, not by Minecraft.',
      'Read by the mod that owns “amber”.',
    ]);
    const editable = whatsInModModel({
      project: madeUpMod(defaultTarget.id),
      editable: (packPath) => packPath.startsWith('data/amber/recipe/'),
    });
    const odd = line(editable.kept, 'odd_planks.json');
    expect(odd.editable).toBe(true);
    expect(odd.sentence).toBe(KEPT_EDITABLE_WORDS);
    expect(odd.asset).toEqual({
      namespace: 'amber',
      path: 'kept/datapack/data/amber/recipe/odd_planks.json',
    });
  });

  it('lists a Bedrock pack’s files of your own and its kept structure (ADR 0160 D4)', () => {
    const project = madeUpMod(defaultTarget.id);
    const amber = project.namespaces.find((namespace) => namespace.name === 'amber');
    amber?.elements.push(
      el('amber:blocks/amber/amber_glass', 'msm:bedrock_file', {
        pack: 'behaviour',
        path: 'blocks/amber/amber_glass.json',
        text: '{}\n',
      }),
    );
    amber?.assets.push({
      path: 'kept/bedrock/behaviour/structures/amber/hut.mcstructure',
      mediaType: 'application/octet-stream',
    });
    const built = whatsInModModel({ project });
    const own = built.adds.find((group) => group.key === 'msm:bedrock_file');
    expect(own?.label).toBe('Bedrock files of your own');
    expect(own?.lines.map((each) => each.name)).toEqual(['Amber glass']);
    const hut = line(built.kept, 'hut.mcstructure');
    expect(hut.sentence).toBe(KEPT_BEDROCK_WORDS);
    expect(hut.editable).toBeUndefined();
  });

  it('credits where it came from, and sums it up in one sentence', () => {
    const built = model();
    expect(built.sources.map((record) => [record.name, record.authors, record.licence.id])).toEqual(
      [['Amber Woods', ['Made-up Maker'], 'MIT']],
    );
    expect(built.summary).toBe(
      'It adds 3 things, has 1 recipe, changes 3 files of Minecraft’s, changes things of 1 other mod and keeps 2 files as they are.',
    );
  });

  it('opens what made a thing the expanders added, not the thing', () => {
    const saved = madeUpMod(defaultTarget.id);
    const expanded: Project = structuredClone(saved);
    const amber = expanded.namespaces.find((namespace) => namespace.name === 'amber');
    amber?.elements.push(
      el('amber:made_by_rules', 'minecraft:recipe', {
        type: 'minecraft:smelting',
        ingredient: 'amber:amber_log',
        result: { id: 'minecraft:charcoal' },
      }),
    );
    const built = whatsInModModel({
      project: expanded,
      saved,
      origins: new Map([
        [
          'amber:made_by_rules#',
          { elementId: 'amber:amber_planks', elementKind: 'minecraft:recipe' },
        ],
      ]),
    });
    const made = built.recipes.find((each) => each.key.includes('made_by_rules'));
    expect(made?.open).toEqual([{ id: 'amber:amber_planks', kind: 'minecraft:recipe' }]);
    expect(made?.madeBy).toBe('amber:amber_planks');
  });

  it('shows no id in any name or sentence', () => {
    const built = model();
    const lines = [
      ...built.adds.flatMap((group) => group.lines),
      ...built.changesMinecraft,
      ...built.otherMods.flatMap((group) => group.lines),
      ...built.recipes,
      ...built.drops,
      ...built.worldgen.flatMap((group) => group.lines),
      ...built.pictures,
      ...built.sounds,
      ...built.words,
      ...built.kept,
    ];
    for (const each of lines) {
      expect(each.name).not.toMatch(/[a-z0-9_]+:[a-z0-9_/]/);
      expect(each.sentence ?? '').not.toMatch(/[a-z0-9_]+:[a-z0-9_/]/);
    }
    expect(built.summary).not.toMatch(/:/);
  });
});

describe('What this mod does: an MSM starter (default 9)', () => {
  it('says what the Wood set adds, by name, each opening its Studio', async () => {
    const { session } = newSession(createMemoryFileSystem());
    const starter = session.library.starters.find((entry) => entry.title === 'Wood set');
    if (starter === undefined) throw new Error('No Wood set starter.');
    expect(await session.newProject({ starterId: starter.id })).toEqual({ ok: true });
    const saved = session.snapshot.project as Project;
    const expansion = await session.expandedProject();
    const built = whatsInModModel({
      project: expansion.project,
      saved,
      origins: expansion.origins,
    });
    const blocks = built.adds.find((group) => group.key === 'blocks');
    expect(blocks?.lines.length).toBeGreaterThanOrEqual(15);
    const savedBlocks = saved.namespaces.flatMap((namespace) =>
      namespace.elements.filter((element: Element) => element.kind === 'msm:block'),
    );
    for (const each of blocks?.lines ?? []) {
      expect(each.open[0]?.kind).toBe('msm:block');
      expect(savedBlocks.some((element) => element.id === each.open[0]?.id)).toBe(true);
    }
    expect(built.sources).toEqual([]);
    expect(built.summary).toMatch(/^It adds \d+ things/);
  }, 60_000);
});

describe('What this mod does: time (ADR 0151 D17)', () => {
  it('builds the model of 8,000 elements well within 2 seconds', () => {
    const project = largeMod(defaultTarget.id, 8_000);
    whatsInModModel({ project });
    const started = performance.now();
    const built = whatsInModModel({ project });
    const took = performance.now() - started;
    console.log(`What this mod does: the model of 8,000 elements in ${Math.round(took)} ms`);
    expect(built.size).toBeGreaterThanOrEqual(8_000);
    expect(built.adds.find((group) => group.key === 'blocks')?.lines.length).toBe(1_600);
    expect(took).toBeLessThan(2_000);
  });
});
