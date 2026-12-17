/**
 * Rename with references, the structured half (ADR 0163 D10, B1504): the reference index sees a
 * model's texture ids, language and other dotted keys, and a mob's model, animation set and
 * event ids; a rename rewrites those that name the renamed thing in one undo step, and the
 * places inside scripts and NBT text it leaves are named after it.
 */

import {
  createMemoryFileSystem,
  type Element,
  type Project,
  type ResourceLocation,
  stableStringify,
} from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  notChangedSentence,
  placesNotChanged,
  renamedText,
} from '../../src/renderer/src/components/rename-not-changed';
import { sharedNameLines } from '../../src/renderer/src/components/shared-name-lines';
import { displayNameOf } from '../../src/renderer/src/session/plain-problems';
import { newSession } from '../session-fixture';

const id = (text: string) => text as ResourceLocation;

async function openSession() {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  await session.newProject();
  await session.schemas();
  return session;
}

const dataOf = (project: Project | null, of: string, kind: string) =>
  project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === of && element.kind === kind)?.data;

const saved = (project: Project | null) => stableStringify(project as never);

/** A block, a block model that draws its picture, and language lines. */
async function blockProject() {
  const session = await openSession();
  session.addElement({
    id: id('demo:ruby_block'),
    kind: 'msm:block',
    data: { display_name: 'Ruby Block', textures: { all: 'demo:block/ruby_block' } },
  });
  session.addElement({
    id: id('demo:block/ruby_block'),
    kind: 'minecraft:model',
    data: { parent: 'minecraft:block/cube_all', textures: { all: 'demo:block/ruby_block' } },
  });
  session.addElement({
    id: id('demo:en_us'),
    kind: 'minecraft:lang',
    data: {
      'block.demo.ruby_block': 'Ruby Block',
      'block.demo.ruby_block.desc': 'Shines',
      'item.demo.ruby_block_shard': 'Not this one',
      'demo.message.hi': 'Hi',
    },
  });
  session.addElement({
    id: id('demo:ruby_title'),
    kind: 'minecraft:recipe',
    data: {
      type: 'minecraft:crafting_shapeless',
      ingredients: ['minecraft:stone'],
      result: {
        id: 'minecraft:stone',
        components: { 'minecraft:item_name': { translate: 'item.demo.ruby_block' } },
      },
    },
  });
  return session;
}

/** A mob with its geo model, animation set, a variant's own model, an event and a name line. */
async function mobProject() {
  const session = await openSession();
  session.addElement({ id: id('demo:entity/wanderer'), kind: 'msm:geo_model', data: {} });
  session.addElement({ id: id('demo:entity/wanderer_tall'), kind: 'msm:geo_model', data: {} });
  session.addElement({
    id: id('demo:entity/wanderer_animations'),
    kind: 'msm:animation',
    data: {},
  });
  session.addElement({
    id: id('demo:wanderer'),
    kind: 'msm:entity',
    data: {
      format: 1,
      category: 'creature',
      size: { width: 0.9, height: 0.9 },
      display_name: 'Wanderer',
      components: {
        'msm:animated_model': {
          model: 'demo:entity/wanderer',
          animations: 'demo:entity/wanderer_animations',
          texture: 'demo:entity/wanderer',
          idle: 'idle',
        },
        'msm:variants': {
          variants: [
            { id: 'tall', texture: 'demo:entity/wanderer', geometry: 'demo:entity/wanderer_tall' },
          ],
        },
        'msm:on_hurt': { event: 'demo:wanderer_hurt' },
      },
      events: { 'demo:wanderer_hurt': { actions: [] } },
    },
  });
  session.addElement({
    id: id('demo:en_us'),
    kind: 'minecraft:lang',
    data: { 'entity.demo.wanderer': 'Wanderer' },
  });
  return session;
}

describe('the reference index sees the structured forms (ADR 0163 D10)', () => {
  it("sees a model's texture ids and the language keys built from an id", async () => {
    const session = await blockProject();
    expect(
      session.references
        .to('demo:block/ruby_block', 'texture')
        .map((reference) => [reference.fromKind, reference.path]),
    ).toEqual([['minecraft:model', '/textures/all']]);
    const dotted = session.references
      .to('demo:ruby_block', '')
      .map((reference) => [reference.from, reference.path, reference.key === true]);
    expect(dotted).toEqual([
      ['demo:en_us', '/block.demo.ruby_block', true],
      ['demo:en_us', '/block.demo.ruby_block.desc', true],
      ['demo:ruby_title', '/result/components/minecraft:item_name/translate', false],
    ]);
  });

  it("sees a mob's model, animation set, its variant's model and its event ids", async () => {
    const session = await mobProject();
    const from = session.references
      .from(id('demo:wanderer'), 'msm:entity')
      .filter((reference) => reference.registry !== '')
      .map((reference) => [reference.path, reference.registry, reference.to]);
    expect(from).toEqual(
      expect.arrayContaining([
        ['/components/msm:animated_model/model', 'geo_model', 'demo:entity/wanderer'],
        [
          '/components/msm:animated_model/animations',
          'animation',
          'demo:entity/wanderer_animations',
        ],
        ['/components/msm:animated_model/texture', 'texture', 'demo:entity/wanderer'],
        ['/components/msm:variants/variants/0/geometry', 'geo_model', 'demo:entity/wanderer_tall'],
        ['/components/msm:on_hurt/event', 'event', 'demo:wanderer_hurt'],
        ['/events/demo:wanderer_hurt', 'event', 'demo:wanderer_hurt'],
      ]),
    );
    const key = session.references
      .to('demo:wanderer_hurt', 'event')
      .find((reference) => reference.path === '/events/demo:wanderer_hurt');
    expect(key?.key).toBe(true);
  });
});

describe('Rename with references, the structured half (ADR 0163 D10)', () => {
  it('renames a block with its language keys in one undo step, leaving its picture', async () => {
    const session = await blockProject();
    const before = session.snapshot.project;
    const result = session.renameElement(id('demo:ruby_block'), id('demo:opal_block'), {
      kind: 'msm:block',
    });
    expect(result).toEqual({ renamed: true, references: 3 });
    const project = session.snapshot.project;
    expect(Object.keys(dataOf(project, 'demo:en_us', 'minecraft:lang') as object)).toEqual([
      'block.demo.opal_block',
      'block.demo.opal_block.desc',
      'item.demo.ruby_block_shard',
      'demo.message.hi',
    ]);
    expect(dataOf(project, 'demo:ruby_title', 'minecraft:recipe')).toMatchObject({
      result: { components: { 'minecraft:item_name': { translate: 'item.demo.opal_block' } } },
    });
    // The picture keeps its name: the model and the block still draw it.
    expect(dataOf(project, 'demo:block/ruby_block', 'minecraft:model')).toMatchObject({
      textures: { all: 'demo:block/ruby_block' },
    });
    expect(session.snapshot.undoLabel).toBe('Rename demo:ruby_block to demo:opal_block');
    session.undo();
    expect(saved(session.snapshot.project)).toBe(saved(before));
  });

  it('writes a new namespace into the language keys', async () => {
    const session = await blockProject();
    session.addNamespace('gems');
    session.renameElement(id('demo:ruby_block'), id('gems:ruby/block'), { kind: 'msm:block' });
    expect(
      Object.keys(dataOf(session.snapshot.project, 'demo:en_us', 'minecraft:lang') as object),
    ).toContain('block.gems.ruby.block');
  });

  it("renames a mob's model and animation set, and the mob with its name line", async () => {
    const session = await mobProject();
    const before = session.snapshot.project;
    session.renameElement(id('demo:entity/wanderer'), id('demo:entity/traveller'), {
      kind: 'msm:geo_model',
    });
    session.renameElement(id('demo:entity/wanderer_animations'), id('demo:entity/walking'), {
      kind: 'msm:animation',
    });
    session.renameElement(id('demo:entity/wanderer_tall'), id('demo:entity/traveller_tall'), {
      kind: 'msm:geo_model',
    });
    session.renameElement(id('demo:wanderer'), id('demo:traveller'), { kind: 'msm:entity' });
    const project = session.snapshot.project;
    const mob = dataOf(project, 'demo:traveller', 'msm:entity') as {
      components: Record<string, unknown>;
      events: Record<string, unknown>;
    };
    expect(mob.components['msm:animated_model']).toEqual({
      model: 'demo:entity/traveller',
      animations: 'demo:entity/walking',
      // The picture is not a thing Rename renames; its id stays.
      texture: 'demo:entity/wanderer',
      idle: 'idle',
    });
    expect(mob.components['msm:variants']).toEqual({
      variants: [
        { id: 'tall', texture: 'demo:entity/wanderer', geometry: 'demo:entity/traveller_tall' },
      ],
    });
    // Event ids name the mob's own events, not things: a rename leaves them as they are.
    expect(mob.components['msm:on_hurt']).toEqual({ event: 'demo:wanderer_hurt' });
    expect(Object.keys(mob.events)).toEqual(['demo:wanderer_hurt']);
    expect(Object.keys(dataOf(project, 'demo:en_us', 'minecraft:lang') as object)).toEqual([
      'entity.demo.traveller',
    ]);
    for (let i = 0; i < 4; i++) session.undo();
    expect(saved(session.snapshot.project)).toBe(saved(before));
  });

  it('names the places inside scripts and NBT text the rename did not change', async () => {
    const session = await blockProject();
    session.addElement({
      id: id('demo:chime'),
      kind: 'msm:script',
      data: {
        lines: [
          'import { msm } from "msm:runtime";',
          '// Rings for demo:ruby_block, not demo:ruby_block_shard',
          'msm.actions.define("demo:ruby_block", () => {});',
        ],
      },
    });
    session.addElement({
      id: id('demo:vault'),
      kind: 'minecraft:structure_template',
      data: { block_entities: [{ nbt: '{LootTable:"demo:ruby_block"}' }] },
    });
    session.renameElement(id('demo:ruby_block'), id('demo:opal_block'), { kind: 'msm:block' });
    const places = placesNotChanged(
      session.snapshot.project,
      (from, kind) => session.references.from(from, kind),
      'demo:ruby_block',
      displayNameOf,
    );
    expect(places).toEqual(['Chime, line 2', 'Chime, line 3', 'Vault']);
    expect(notChangedSentence(places)).toBe(
      'Ids inside scripts and NBT text were not changed: Chime, line 2; Chime, line 3; Vault.',
    );
    const from = (of: ResourceLocation, kind: string) => session.references.from(of, kind);
    expect(
      renamedText('Renamed.', session.snapshot.project, from, 'demo:ruby_block', displayNameOf),
    ).toBe(
      'Renamed. Ids inside scripts and NBT text were not changed: Chime, line 2; Chime, line 3; Vault.',
    );
    expect(
      renamedText('Renamed.', session.snapshot.project, from, 'demo:opal_block', displayNameOf),
    ).toBe(undefined);
  });

  it('says nothing when every place changed, and counts the places past five', () => {
    expect(notChangedSentence([])).toBe('');
    expect(notChangedSentence(['A', 'B', 'C', 'D', 'E', 'F', 'G'])).toBe(
      'Ids inside scripts and NBT text were not changed: A; B; C; D; E and 2 more.',
    );
  });

  it('lists a dotted key of a shared name with its own text (ADR 0156 D5)', async () => {
    const session = await blockProject();
    const project = session.snapshot.project as Project;
    const block = project.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((element) => element.id === 'demo:ruby_block') as Element;
    const dotted = session.references.to('demo:ruby_block', '');
    const lines = sharedNameLines(project, block, dotted);
    expect(lines.lines.map((line) => [line.where, line.text])).toEqual([
      ['En us', 'block.demo.ruby_block'],
      ['En us', 'block.demo.ruby_block.desc'],
      ['Ruby title', 'item.demo.ruby_block'],
    ]);
  });
});
