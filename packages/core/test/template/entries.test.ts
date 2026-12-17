import { createHash } from 'node:crypto';
import type { ContentBundle, ResourceLocation } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  checkTemplateEntryList,
  readTemplateEntries,
  TEMPLATE_LIMITS,
  type TemplateEntry,
  TemplateFormatError,
  templateEntries,
  toPlaceholders,
} from '../../src/template/index';
import { manifestFor, manifestJson, oggBytes, pngBytes, rubyBundle } from './helpers';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const placed = (): ContentBundle => toPlaceholders(rubyBundle(), 'gems', 'ruby');
const entriesOf = (bundle = placed()): TemplateEntry[] =>
  templateEntries(bundle, manifestFor(bundle), pngBytes());

function sha256(entries: readonly TemplateEntry[]): string {
  const hash = createHash('sha256');
  for (const entry of entries) {
    hash.update(entry.path);
    hash.update(new Uint8Array([0]));
    hash.update(entry.bytes);
  }
  return hash.digest('hex');
}

const withEntry = (path: string, bytes: Uint8Array): TemplateEntry[] => [
  ...entriesOf(),
  { path, bytes },
];

describe('templateEntries (ADR 0161 D3)', () => {
  it('writes template.json, one file an element, the assets and the picture, sorted by path', () => {
    const paths = entriesOf().map((entry) => entry.path);
    expect(paths).toEqual([...paths].sort());
    expect(paths).toContain('template.json');
    expect(paths).toContain('picture.png');
    expect(paths).toContain('elements/{{namespace}}/msm/block/{{name}}_ore.json');
    expect(paths).toContain('elements/{{namespace}}/minecraft/model/block/{{name}}_ore.json');
    expect(paths).toContain('assets/{{namespace}}/textures/block/{{name}}_ore.png');
    expect(paths).toContain('assets/{{namespace}}/sounds/chime.ogg');
    expect(paths).toHaveLength(1 + 9 + 5 + 1);
  });

  it('writes template.json and the elements with sorted keys, two spaces and a newline', () => {
    const entries = entriesOf();
    const manifest = new TextDecoder().decode(
      entries.find((e) => e.path === 'template.json')?.bytes,
    );
    expect(manifest.startsWith('{\n  "author": "Someone",\n  "category": "Blocks",\n')).toBe(true);
    expect(manifest.endsWith('}\n')).toBe(true);
    const item = new TextDecoder().decode(
      entries.find((e) => e.path === 'elements/{{namespace}}/msm/item/{{name}}.json')?.bytes,
    );
    expect(item).toBe(
      '{\n  "data": {\n    "display_name": "{{Name}}",\n    "texture": "{{namespace}}:item/{{name}}"\n  },\n  "id": "{{namespace}}:{{name}}",\n  "kind": "msm:item"\n}\n',
    );
  });

  it('gives the same entries, and the same SHA-256, for the same input in any order', () => {
    const first = entriesOf();
    const second = entriesOf();
    const shuffled = placed();
    shuffled.elements.reverse();
    shuffled.assets.reverse();
    const third = entriesOf(shuffled);
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    expect(sha256(third)).toBe(sha256(first));
  });

  it('writes no picture entry when there is none', () => {
    const bundle = placed();
    const entries = templateEntries(bundle, manifestFor(bundle), null);
    expect(entries.some((entry) => entry.path === 'picture.png')).toBe(false);
    expect(readTemplateEntries(entries).picture).toBeNull();
  });

  it('refuses a manifest whose element counts do not match', () => {
    const bundle = placed();
    expect(() =>
      templateEntries(bundle, manifestFor(bundle, { elements: { 'msm:block': 1 } }), null),
    ).toThrow(/does not count the elements/);
  });

  it('refuses hasScripts false when a function, script or rule is there', () => {
    const bundle = placed();
    expect(() => templateEntries(bundle, manifestFor(bundle, { hasScripts: false }), null)).toThrow(
      /hasScripts/,
    );
  });

  it('refuses a pack metadata kind', () => {
    for (const kind of ['msm:mod', 'minecraft:pack_mcmeta']) {
      const bundle: ContentBundle = {
        elements: [{ id: '{{namespace}}:pack' as ResourceLocation, kind, data: {} }],
        assets: [],
      };
      expect(() => templateEntries(bundle, manifestFor(bundle), null)).toThrow(TemplateFormatError);
    }
  });

  it('refuses an asset that is not a picture, sound, model or animation', () => {
    const bundle = placed();
    bundle.assets.push({ namespace: '{{namespace}}', path: 'data/notes.txt', bytes: encode('x') });
    expect(() => templateEntries(bundle, manifestFor(bundle), null)).toThrow(
      /not a picture, a sound, a model or an animation/,
    );
  });
});

describe('readTemplateEntries', () => {
  it('reads back what templateEntries wrote', () => {
    const bundle = placed();
    const read = readTemplateEntries(entriesOf(bundle));
    expect(read.manifest).toEqual(manifestFor(bundle));
    expect(read.picture).toEqual(pngBytes());
    expect([...read.bundle.elements].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual(
      [...bundle.elements].sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    expect(read.bundle.assets).toHaveLength(5);
  });

  it('reads entries in any order', () => {
    const entries = entriesOf();
    expect(readTemplateEntries([...entries].reverse())).toEqual(readTemplateEntries(entries));
  });

  it('refuses an entry outside template.json, elements/, assets/ and picture.png', () => {
    for (const path of [
      'readme.txt',
      'scripts/run.js',
      '../template.json',
      '/template.json',
      'elements/x.json',
      'elements/{{namespace}}/msm/block/../x.json',
      'elements/{{namespace}}/msm/block/x.txt',
      'assets/{{namespace}}/textures/x.txt',
      'assets/{{namespace}}/textures/X.png',
      'assets/{{namespace}}/textures/x.jar',
      'assets/{{other}}/textures/x.png',
      'picture.jpg',
    ]) {
      expect(() => readTemplateEntries(withEntry(path, pngBytes())), path).toThrow(
        /is not one a template may hold/,
      );
    }
  });

  it('refuses a path twice and a package without template.json', () => {
    const entries = entriesOf();
    expect(() => readTemplateEntries([...entries, entries[0] as TemplateEntry])).toThrow(/twice/);
    expect(() => readTemplateEntries(entries.filter((e) => e.path !== 'template.json'))).toThrow(
      /has no template.json/,
    );
  });

  it('refuses an element file that is not where its id and kind put it', () => {
    const entries = entriesOf().map((entry) =>
      entry.path === 'elements/{{namespace}}/msm/item/{{name}}.json'
        ? { ...entry, path: 'elements/{{namespace}}/msm/item/other.json' }
        : entry,
    );
    expect(() => readTemplateEntries(entries)).toThrow(/is not where its id and kind put it/);
  });

  it('refuses an unknown field in an element file, and an element without data', () => {
    const swap = (body: string) =>
      entriesOf().map((entry) =>
        entry.path === 'elements/{{namespace}}/msm/item/{{name}}.json'
          ? { ...entry, bytes: encode(body) }
          : entry,
      );
    expect(() =>
      readTemplateEntries(
        swap('{"id":"{{namespace}}:{{name}}","kind":"msm:item","data":{},"run":1}'),
      ),
    ).toThrow(/"run" is not a field this format knows/);
    expect(() =>
      readTemplateEntries(swap('{"id":"{{namespace}}:{{name}}","kind":"msm:item"}')),
    ).toThrow(/"data" is missing/);
    expect(() => readTemplateEntries(swap('not json'))).toThrow(/is not JSON/);
  });

  it('refuses a picture or sound whose bytes are not PNG or Ogg, and a text asset not JSON', () => {
    const swap = (path: string, bytes: Uint8Array) =>
      entriesOf().map((entry) => (entry.path === path ? { ...entry, bytes } : entry));
    expect(() => readTemplateEntries(swap('picture.png', oggBytes()))).toThrow(/not a PNG/);
    expect(() =>
      readTemplateEntries(swap('assets/{{namespace}}/textures/item/{{name}}.png', encode('x'))),
    ).toThrow(/not a PNG/);
    expect(() =>
      readTemplateEntries(swap('assets/{{namespace}}/sounds/chime.ogg', pngBytes())),
    ).toThrow(/not an Ogg/);
    expect(() =>
      readTemplateEntries(
        swap('assets/{{namespace}}/textures/trims/{{name}}.png.mcmeta', encode('{')),
      ),
    ).toThrow(/is not JSON/);
  });

  it('refuses a manifest that is not valid, naming the field', () => {
    const json = manifestJson(placed());
    json.licence = 'GPL-3.0-only';
    const entries = entriesOf().map((entry) =>
      entry.path === 'template.json' ? { ...entry, bytes: encode(JSON.stringify(json)) } : entry,
    );
    expect(() => readTemplateEntries(entries)).toThrow(/template.json: "licence" must be one of/);
  });
});

describe('the limits (ADR 0161 D3 as found, KQ5)', () => {
  it('are 5 MB zipped, 16 MB unzipped, 2,000 entries and 512 KB the picture', () => {
    expect(TEMPLATE_LIMITS.packageBytes).toBe(5 * 1024 * 1024);
    expect(TEMPLATE_LIMITS.unpackedBytes).toBe(16 * 1024 * 1024);
    expect(TEMPLATE_LIMITS.entries).toBe(2000);
    expect(TEMPLATE_LIMITS.pictureBytes).toBe(512 * 1024);
  });

  it('refuses more than 2,000 entries', () => {
    const entries = entriesOf();
    const extra: TemplateEntry[] = [];
    for (let i = entries.length; i <= TEMPLATE_LIMITS.entries; i++) {
      extra.push({ path: `assets/{{namespace}}/textures/fill/f${i}.png`, bytes: pngBytes() });
    }
    expect(() => checkTemplateEntryList([...entries, ...extra])).toThrow(/more than 2000 files/);
    expect(() => checkTemplateEntryList([...entries, ...extra.slice(1)])).not.toThrow();
  });

  it('refuses more than 16 MB unzipped', () => {
    const big = pngBytes(0, TEMPLATE_LIMITS.unpackedBytes);
    expect(() =>
      checkTemplateEntryList(withEntry('assets/{{namespace}}/textures/big.png', big)),
    ).toThrow(/larger than 16 MB unpacked/);
  });

  it('refuses a picture above 512 KB and takes one of exactly 512 KB', () => {
    const swap = (bytes: Uint8Array) =>
      entriesOf().map((entry) => (entry.path === 'picture.png' ? { ...entry, bytes } : entry));
    expect(() =>
      checkTemplateEntryList(swap(pngBytes(0, TEMPLATE_LIMITS.pictureBytes + 1))),
    ).toThrow(/larger than 512 KB/);
    expect(() =>
      checkTemplateEntryList(swap(pngBytes(0, TEMPLATE_LIMITS.pictureBytes))),
    ).not.toThrow();
  });
});
