/**
 * The clips' index lines and lazy scripts (B1031): every card's index line (in the first paint)
 * has its script (`showcase/scripts/`, loaded with the clip view and the land still), no script
 * is left without a card, only the lazy chunks import the scripts, and no clip's script changed
 * in the split (each whole clip, its keys sorted and the new `world` flag left out, hashes as it
 * did before B1031).
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PlayableClip } from '../../../src/renderer/src/showcase/clip';
import { FLOW_CARDS } from '../../../src/renderer/src/showcase/flow-clips';
import {
  clipScript,
  flowClips,
  playable,
  SHOWCASE_CLIPS,
} from '../../../src/renderer/src/showcase/scripts';
import { FLOW_SCRIPTS } from '../../../src/renderer/src/showcase/scripts/flow-scripts';
import { SHOWCASE_SCRIPTS } from '../../../src/renderer/src/showcase/scripts/showcase-scripts';
import { SHOWCASES } from '../../../src/renderer/src/showcase/showcases';

/** Each clip's hash before the split (B1031), by clip id. */
const BEFORE: Readonly<Record<string, string>> = {
  'wood-set': 'f08104b754d52460',
  pet: 'cb9eaf2a193483e3',
  crop: 'c0b5f7cfb70424f8',
  machine: '2e22d6685da1765d',
  vehicle: 'c65f18127252430d',
  portal: '2f943ee9524ace37',
  sparkles: '4b7f04ac238082ab',
  trader: '177b2f36106c2302',
  fluid: '44eedb3a49f390db',
  rules: 'ff86f9cbc90ca616',
  'world-islands': 'ca762e5cddae44d2',
  'world-mountains': 'e8fcbeedce7422f8',
  'world-caves': 'bd92d204dcb07dee',
  // B1040's card 14, added after the split (its gallery card reuses it).
  'world-designer': 'e013d579e3de3bf3',
  'flow-custom_ore': '4ba1c031c51d5d48',
  'flow-gear-set': '0fcf308a05ac3f68',
  'flow-simple-block': 'ff3c652b1870cf91',
  'flow-stone-set': '42619ee65a0faab6',
  'flow-tree': 'a019e348d0737e3a',
  'flow-cave-plants': '828bb76e38d90674',
  'flow-desert-plants': 'e5d67f3e57672287',
  'flow-flower-pot': '53c284587b968e40',
  'flow-copper-set': '17892ec6901ca44e',
  'flow-lights': 'c146c171ac474b0c',
  'flow-bed': 'd91a1c65b0c13a18',
  'flow-fluid': 'c8eb36b8d1973b3c',
  'flow-storage-crate': 'ad6c17330ffc8297',
  'flow-cake': 'e2b410720f09caea',
  'flow-particle': 'e6a7cba544e7e3ef',
  'flow-village-job': 'c5b4ef5939a99111',
  'flow-custom_mob': 'e9e6646f9ff7a873',
  'flow-pet': '7b6cd8b2ec5a46ac',
  'flow-farm-animal': '38774adf486e73e7',
  'flow-mount': '7b9f93b34a56af92',
  'flow-wandering-merchant': 'f7e6eb36bf2af443',
  'flow-flying-mob': 'e2bb9917ecf360c1',
  'flow-water-mob': '2afd0a76d4e75d26',
  'flow-boss': 'f5245bf0f81f3bc8',
  'flow-vehicle-car': 'c282b1aef5b58166',
  'flow-vehicle-tank': '8d457e2017104815',
  'flow-vehicle-plane': 'fdb892867fd20d71',
  'flow-vehicle-boat': '3d84e38aeed9c3d1',
  'flow-scripted_ore': 'a7d697c3208520a8',
  'flow-creative-tab': '904c420f3549eb4c',
  'flow-lucky-block': 'c586be13df129fb2',
};

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .filter((key) => key !== 'world')
        .sort()
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

const hashOf = (clip: PlayableClip): string =>
  createHash('sha256')
    .update(JSON.stringify(sorted(clip)))
    .digest('hex')
    .slice(0, 16);

const RENDERER = join(__dirname, '../../../src/renderer/src');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the clips split into index lines and scripts', () => {
  it('gives every index line its script, and every script a card', () => {
    const lines = [
      ...SHOWCASES,
      ...Object.values(FLOW_CARDS).flatMap((card) => (card.clip === null ? [] : [card.clip])),
    ];
    for (const line of lines) expect(clipScript(line.id), line.id).toBeDefined();
    const ids = new Set(lines.map((line) => line.id));
    for (const id of [...Object.keys(SHOWCASE_SCRIPTS), ...Object.keys(FLOW_SCRIPTS)]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it('keeps the index lines free of scripts, and marks the world cards', () => {
    for (const line of SHOWCASES) {
      expect(Object.keys(line).sort(), line.id).toEqual(
        expect.arrayContaining(['exampleId', 'id', 'make', 'sentence', 'title']),
      );
      expect('steps' in line, line.id).toBe(false);
      const script = clipScript(line.id);
      expect(line.world === true, line.id).toBe(script?.ground.kind === 'generated');
    }
    for (const card of Object.values(FLOW_CARDS)) {
      if (card.clip !== null) expect('steps' in card.clip, card.flowId).toBe(false);
    }
  });

  it('joins a line to the same clip each time, and leaves a whole clip as it is', () => {
    const line = SHOWCASES[0];
    if (line === undefined) throw new Error('No showcase');
    const clip = playable(line);
    expect(playable(line)).toBe(clip);
    expect(playable(clip)).toBe(clip);
    expect(SHOWCASE_CLIPS[0]).toBe(clip);
    expect(() => playable({ ...line, id: 'nothing' })).toThrow('The clip nothing has no script.');
  });

  it('changes no clip', () => {
    const clips = new Map<string, PlayableClip>();
    for (const clip of [...SHOWCASE_CLIPS, ...flowClips()]) clips.set(clip.id, clip);
    expect([...clips.keys()].sort()).toEqual(Object.keys(BEFORE).sort());
    for (const [id, clip] of clips) expect(hashOf(clip), id).toBe(BEFORE[id]);
  });

  it('is imported only by the lazy chunks (the clip view and the land still)', () => {
    const scripts = join(RENDERER, 'showcase', 'scripts');
    const importsScripts = (path: string): boolean =>
      [...readFileSync(path, 'utf8').matchAll(/from '(\.[^']*)'/g)].some((match) => {
        const target = resolve(dirname(path), match[1] ?? '');
        return target === scripts || target.startsWith(`${scripts}/`);
      });
    const importers = sources(RENDERER)
      .filter((path) => !path.startsWith(scripts) && importsScripts(path))
      .map((path) => relative(RENDERER, path).split('\\').join('/'))
      .sort();
    expect(importers).toEqual(['showcase/ClipView.tsx', 'showcase/land-still.ts']);
  });
});
