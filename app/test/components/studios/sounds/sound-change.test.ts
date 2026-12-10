/**
 * B1227: a change of Minecraft's sound events holds only the changed events; replacing drops
 * Minecraft's (`replace: true`), adding keeps them, keeping one of Minecraft's files under replace
 * names it in full. MSM's own made-up events and file names only.
 */

import { createEmptyProject } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  addOwn,
  bringInSound,
  eventData,
  eventModel,
  findEvents,
  keepMinecraft,
  keyItem,
  replaceWith,
  setKept,
  wishOf,
  withoutMinecraftSounds,
  withoutOwn,
} from '../../../../src/renderer/src/studios/sounds/sound-change';

/** MSM's own stand-in of one of Minecraft's events. */
const MOO = {
  subtitle: 'subtitles.test.moo',
  sounds: ['test/moo1', { name: 'test/moo2', volume: 0.5 }],
};

const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 2, 0, 0]);

describe('a change of Minecraft sound events (B1227)', () => {
  it('replaces an event: replace true, only the user sound listed, Minecraft subtitle named', () => {
    const model = eventModel('test.moo', MOO, undefined);
    expect(model.changed).toBe(false);
    expect(model.minecraftFiles.map((row) => row.kept)).toEqual([true, true]);
    const data = eventData(model, replaceWith(model, 'demo:my_moo'), undefined);
    // B1223 S2: replace drops the subtitle unless the event names one.
    expect(data).toEqual({
      replace: true,
      sounds: ['demo:my_moo'],
      subtitle: 'subtitles.test.moo',
    });
    expect(eventModel('test.moo', MOO, data).subtitle).toBeUndefined();
  });

  it('adds a sound: no replace, Minecraft sounds stay the game own', () => {
    const model = eventModel('test.moo', MOO, undefined);
    expect(eventData(model, addOwn(model, 'demo:extra'), undefined)).toEqual({
      sounds: ['demo:extra'],
    });
  });

  it('keeps one of Minecraft files under replace by naming it in full, with its settings', () => {
    const model = eventModel('test.moo', MOO, undefined);
    const data = eventData(model, setKept(model, 0, false), undefined);
    expect(data).toEqual({
      replace: true,
      sounds: [{ name: 'minecraft:test/moo2', volume: 0.5 }],
      subtitle: 'subtitles.test.moo',
    });
    const again = eventModel('test.moo', MOO, data);
    expect(again.replaces).toBe(true);
    expect(again.minecraftFiles.map((row) => row.kept)).toEqual([false, true]);
    expect(again.own).toEqual([]);
  });

  it('keeps Minecraft sounds back, so only the user sound is added', () => {
    const replaced = eventModel('test.moo', MOO, { replace: true, sounds: ['demo:my_moo'] });
    expect(replaced.own.map((row) => row.name)).toEqual(['demo:my_moo']);
    expect(eventData(replaced, keepMinecraft(replaced), undefined)).toEqual({
      sounds: ['demo:my_moo'],
    });
  });

  it('takes an event out of the change when it changes nothing', () => {
    const added = eventModel('test.moo', MOO, { sounds: ['demo:extra'] });
    expect(eventData(added, withoutOwn(added, 0), { sounds: ['demo:extra'] })).toBeUndefined();
    const plain = eventModel('test.moo', MOO, undefined);
    expect(eventData(plain, wishOf(plain), undefined)).toBeUndefined();
  });

  it('a subtitle of the user replaces, keeping Minecraft files named, and other keys of the event', () => {
    const model = eventModel('test.moo', MOO, { stream: true, sounds: ['demo:a'] } as never);
    const data = eventData(
      model,
      { ...wishOf(model), subtitle: 'subtitles.demo.moo' },
      {
        stream: true,
        sounds: ['demo:a'],
      },
    );
    // B1223 S2: a subtitle is read only under replace, so Minecraft's kept files are listed again.
    expect(data).toEqual({
      stream: true,
      replace: true,
      sounds: ['minecraft:test/moo1', { name: 'minecraft:test/moo2', volume: 0.5 }, 'demo:a'],
      subtitle: 'subtitles.demo.moo',
    });
    const again = eventModel('test.moo', MOO, data);
    expect(again.subtitle).toBe('subtitles.demo.moo');
    expect(again.minecraftFiles.map((row) => row.kept)).toEqual([true, true]);
    expect(again.own.map((row) => row.name)).toEqual(['demo:a']);
    // Back to Minecraft's subtitle with nothing else changed: no replace, only the user's sound.
    expect(eventData(again, { ...wishOf(again), subtitle: undefined }, data)).toEqual({
      stream: true,
      sounds: ['demo:a'],
    });
  });

  it('brings a picked sound into the user namespace under a free name', () => {
    const project = createEmptyProject('Demo');
    project.namespaces.push({
      name: 'demo',
      elements: [],
      assets: [{ path: 'sounds/my_moo.ogg', mediaType: 'audio/ogg' }] as never,
    });
    const brought = bringInSound(project, 'demo', 'My Moo.ogg', OGG);
    expect(brought.name).toBe('demo:my_moo_2');
    expect(brought.items[0]).toMatchObject({
      op: 'asset',
      asset: { namespace: 'demo', path: 'sounds/my_moo_2.ogg' },
    });
    expect(() => bringInSound(project, 'demo', 'noise.ogg', new Uint8Array([1, 2, 3, 4]))).toThrow(
      /not an Ogg file/,
    );
  });

  it('makes one item for an event: a new element, or an update keeping the other events', () => {
    const made = keyItem('minecraft:sounds', 'minecraft:sounds', undefined, 'test.moo', {
      sounds: [],
    });
    expect(made).toMatchObject({ op: 'create', after: { 'test.moo': { sounds: [] } } });
    const before = { 'test.other': { sounds: ['demo:x'] }, 'test.moo': { sounds: ['demo:y'] } };
    const out = keyItem('minecraft:sounds', 'minecraft:sounds', before, 'test.moo', undefined);
    expect(out).toMatchObject({
      op: 'update',
      before,
      after: { 'test.other': { sounds: ['demo:x'] } },
    });
  });

  it('finds Minecraft events by words and subtitles, and plays Minecraft own without the change', () => {
    const names = ['test.moo', 'test.door.open', 'music.test'];
    expect(findEvents(names, 'door', () => undefined)).toEqual(['test.door.open']);
    expect(
      findEvents(names, 'hello', (key) => (key === 'test.moo' ? 'Hello cow' : undefined)),
    ).toEqual(['test.moo']);
    const project = createEmptyProject('Demo');
    project.namespaces.push({
      name: 'minecraft',
      elements: [{ id: 'minecraft:sounds', kind: 'minecraft:sounds', data: {} } as never],
      assets: [],
    });
    expect(withoutMinecraftSounds(project).namespaces[0]?.elements).toEqual([]);
  });
});
