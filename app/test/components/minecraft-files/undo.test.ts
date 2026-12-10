/**
 * The two ways in of **Change something in Minecraft** through the session (ADR 0150 D3; B1224):
 * each **Change this in Minecraft** and **Start from this** the picker runs is one undo step of
 * `applyChangeset`, and Undo takes all of it back. A picture goes to the painter instead (its Save
 * is the step, `mc-texture-override.test.ts`). MSM's own stand-ins at Minecraft's paths only.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  changeEntry,
  loadCatalogue,
  type MinecraftFilesHost,
  startEntry,
} from '../../../src/renderer/src/components/minecraft-files/use-minecraft-files';
import type { MinecraftEntry } from '../../../src/renderer/src/minecraft-files/catalogue';
import { fakeHost, newMinecraftSession, RECIPE } from './fake-host';

async function setUp() {
  const session = await newMinecraftSession();
  const namespace = session.snapshot.project?.namespaces[0]?.name ?? 'demo';
  const host = (): MinecraftFilesHost => ({
    ...fakeHost({ project: session.snapshot.project }),
    namespace,
    referencesForRename: (project, id) => session.referencesForRename(project, id),
    apply: async (change) => {
      if (change.items.length > 0) {
        await session.applyChangeset(change.items, change.label, { writes: change.writes });
      }
    },
  });
  const loaded = await loadCatalogue(host());
  if (loaded.state !== 'ready') throw new Error(`The catalogue is ${loaded.state}`);
  const entry = (path: string, key?: string): MinecraftEntry => {
    const found = loaded.catalogue.entries.find((each) => each.path === path && each.key === key);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const ids = () =>
    (session.snapshot.project?.namespaces ?? [])
      .flatMap((each) => each.elements.map((element) => element.id))
      .sort();
  return { session, host, entry, ids, namespace };
}

describe('Change something in Minecraft: one undo step a way in (ADR 0150 D3)', () => {
  it('changes a recipe at Minecraft’s own path in one step', async () => {
    const { session, host, entry, ids } = await setUp();
    const before = ids();
    await changeEntry(host(), entry('data/minecraft/recipe/stone_bricks.json'));
    expect(ids()).toEqual([...before, 'minecraft:stone_bricks'].sort());
    expect(session.snapshot.undoLabel).toBe("Change Minecraft's Test bricks item");
    expect(session.undo()).toBe(true);
    expect(ids()).toEqual(before);
  });

  it('starts a recipe of the mod’s own from Minecraft’s in one step', async () => {
    const { session, host, entry, ids, namespace } = await setUp();
    const before = ids();
    await startEntry(host(), entry('data/minecraft/recipe/stone_bricks.json'), 'Ruby bricks');
    expect(ids()).toEqual([...before, `${namespace}:ruby_bricks`].sort());
    const made = session.snapshot.project?.namespaces
      .flatMap((each) => each.elements)
      .find((element) => element.id === `${namespace}:ruby_bricks`);
    expect(made?.data).toEqual(RECIPE);
    expect(session.snapshot.undoLabel).toBe("Start from Minecraft's Test bricks item");
    expect(session.undo()).toBe(true);
    expect(ids()).toEqual(before);
  });

  it('changes a sound event and a language each in one step', async () => {
    const { session, host, entry, ids } = await setUp();
    const before = ids();
    await changeEntry(host(), entry('minecraft/sounds.json', 'entity.cow.ambient'));
    await changeEntry(host(), entry('minecraft/lang/de_de.json'));
    expect(ids()).toEqual([...before, 'minecraft:de_de', 'minecraft:sounds'].sort());
    expect(session.undo()).toBe(true);
    expect(ids()).toEqual([...before, 'minecraft:sounds'].sort());
    expect(session.undo()).toBe(true);
    expect(ids()).toEqual(before);
  });

  it('opens an existing change without a step', async () => {
    const { session, host, entry } = await setUp();
    await changeEntry(host(), entry('data/minecraft/recipe/stone_bricks.json'));
    const label = session.snapshot.undoLabel;
    const apply = vi.fn<MinecraftFilesHost['apply']>(async () => {});
    await changeEntry({ ...host(), apply }, entry('data/minecraft/recipe/stone_bricks.json'));
    expect(apply.mock.calls[0]?.[0]).toMatchObject({ items: [] });
    expect(session.snapshot.undoLabel).toBe(label);
  });

  it('sends a picture to the painter rather than writing it', async () => {
    const { session, host, entry } = await setUp();
    const paint = vi.fn();
    const label = session.snapshot.undoLabel;
    await changeEntry({ ...host(), paint }, entry('assets/minecraft/textures/block/stone.png'));
    expect(paint).toHaveBeenCalledTimes(1);
    expect(session.snapshot.undoLabel).toBe(label);
  });
});
