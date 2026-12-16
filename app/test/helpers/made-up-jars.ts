/**
 * Made-up mod jars for the changed copy's tests (ADR 0151 R2; B1258), written by hand the way
 * Java tooling writes jars: deflated entries followed by a data descriptor (with or without its
 * signature), stored entries, a nested jar under `META-INF/jars/`, and, for a signed jar, made-up
 * signature files. Every byte is MSM's own: the "class" is a few made-up bytes after the class
 * file magic, the words are MSM's, the pictures come from `makePng`. Nothing of anyone else's.
 */

import { createHash, randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { strToU8 } from 'fflate';
import { crc32, makePng } from './synthetic-jar';

/** One entry of a made-up jar. */
export interface MadeUpEntry {
  readonly name: string;
  readonly data: Uint8Array;
  /** 0 stored, 8 deflated (default). */
  readonly method?: 0 | 8;
  /** A data descriptor after the data: with its signature (16 bytes) or without (12). */
  readonly descriptor?: 'signed' | 'bare' | 'none';
}

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const DESCRIPTOR = 0x08074b50;

function header(size: number): { bytes: Uint8Array; view: DataView } {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A jar of `entries` in order, written with local headers, descriptors and a central directory. */
export function jarOf(entries: readonly MadeUpEntry[], comment = ''): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = strToU8(entry.name);
    const method = entry.method ?? 8;
    const descriptor = entry.descriptor ?? (method === 8 ? 'signed' : 'none');
    const data = method === 8 ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;
    const crc = crc32(entry.data);
    const flags = descriptor === 'none' ? 0 : 0x0008;
    const local = header(30);
    local.view.setUint32(0, LOCAL, true);
    local.view.setUint16(4, 20, true);
    local.view.setUint16(6, flags, true);
    local.view.setUint16(8, method, true);
    local.view.setUint16(10, 0x6000, true);
    local.view.setUint16(12, 0x5a21, true);
    if (descriptor === 'none') {
      local.view.setUint32(14, crc, true);
      local.view.setUint32(18, data.length, true);
      local.view.setUint32(22, entry.data.length, true);
    }
    local.view.setUint16(26, name.length, true);
    const record: Uint8Array[] = [local.bytes, name, data];
    if (descriptor !== 'none') {
      const tail = header(descriptor === 'signed' ? 16 : 12);
      let at = 0;
      if (descriptor === 'signed') {
        tail.view.setUint32(0, DESCRIPTOR, true);
        at = 4;
      }
      tail.view.setUint32(at, crc, true);
      tail.view.setUint32(at + 4, data.length, true);
      tail.view.setUint32(at + 8, entry.data.length, true);
      record.push(tail.bytes);
    }
    const written = concat(record);
    parts.push(written);
    const dir = header(46);
    dir.view.setUint32(0, CENTRAL, true);
    dir.view.setUint16(4, 0x0314, true);
    dir.view.setUint16(6, 20, true);
    dir.view.setUint16(8, flags, true);
    dir.view.setUint16(10, method, true);
    dir.view.setUint16(12, 0x6000, true);
    dir.view.setUint16(14, 0x5a21, true);
    dir.view.setUint32(16, crc, true);
    dir.view.setUint32(20, data.length, true);
    dir.view.setUint32(24, entry.data.length, true);
    dir.view.setUint16(28, name.length, true);
    dir.view.setUint32(42, offset, true);
    central.push(concat([dir.bytes, name]));
    offset += written.length;
  }
  const directory = concat(central);
  const commentBytes = strToU8(comment);
  const end = header(22);
  end.view.setUint32(0, END, true);
  end.view.setUint16(8, entries.length, true);
  end.view.setUint16(10, entries.length, true);
  end.view.setUint32(12, directory.length, true);
  end.view.setUint32(16, offset, true);
  end.view.setUint16(20, commentBytes.length, true);
  return concat([...parts, directory, end.bytes, commentBytes]);
}

const json = (value: unknown): Uint8Array => strToU8(`${JSON.stringify(value, null, 2)}\n`);

/** The made-up mod's namespace. */
export const MADE_UP_MOD_NS = 'msm_made_up_mod';

/** A made-up class file: the class file magic, then MSM's own made-up bytes. */
export const MADE_UP_CLASS = new Uint8Array([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 69, 1, 2, 3, 4]);

/**
 * The entries of a made-up Fabric mod: its description, a class, a Mixin configuration, a nested
 * jar (stored), a picture, a model, a block state, a recipe with its recipe advancement and one
 * more recipe, a loot table, a tag, a language file; deflated entries carry data descriptors of
 * both kinds, and two entries are stored.
 */
export function madeUpModEntries(): MadeUpEntry[] {
  const ns = MADE_UP_MOD_NS;
  return [
    { name: 'META-INF/MANIFEST.MF', data: strToU8('Manifest-Version: 1.0\r\n\r\n') },
    {
      name: 'fabric.mod.json',
      data: json({
        schemaVersion: 1,
        id: ns,
        version: '1.0.0',
        name: 'Made-up mod',
        license: 'MIT',
        entrypoints: { main: ['dev.msm.madeup.Init'] },
        mixins: [`${ns}.mixins.json`],
        jars: [{ file: 'META-INF/jars/made-up-nested.jar' }],
      }),
    },
    { name: `${ns}.mixins.json`, data: json({ package: 'dev.msm.madeup.mixin', mixins: [] }) },
    { name: 'dev/', data: new Uint8Array(), method: 0, descriptor: 'none' },
    { name: 'dev/msm/madeup/Init.class', data: MADE_UP_CLASS, descriptor: 'bare' },
    {
      name: 'META-INF/jars/made-up-nested.jar',
      data: jarOf([
        {
          name: 'fabric.mod.json',
          data: json({ schemaVersion: 1, id: `${ns}_nested`, version: '1.0.0' }),
        },
      ]),
      method: 0,
      descriptor: 'none',
    },
    { name: `assets/${ns}/textures/block/glow.png`, data: makePng(16, 16) },
    {
      name: `assets/${ns}/models/block/glow.json`,
      data: json({ parent: 'minecraft:block/cube_all', textures: { all: `${ns}:block/glow` } }),
    },
    {
      name: `assets/${ns}/blockstates/glow.json`,
      data: json({ variants: { '': { model: `${ns}:block/glow` } } }),
    },
    {
      name: `assets/${ns}/lang/en_us.json`,
      data: json({ [`block.${ns}.glow`]: 'Glow block', [`item.${ns}.wand`]: 'Wand' }),
    },
    {
      name: `data/${ns}/recipe/glow.json`,
      data: json({
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:stick'],
        result: { id: 'minecraft:stick' },
      }),
    },
    {
      name: `data/${ns}/recipe/wand.json`,
      data: json({
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:dirt'],
        result: { id: 'minecraft:stick' },
      }),
    },
    {
      name: `data/${ns}/advancement/recipes/misc/wand.json`,
      data: json({
        parent: 'minecraft:recipes/root',
        criteria: { has: { trigger: 'minecraft:inventory_changed' } },
        rewards: { recipes: [`${ns}:wand`] },
      }),
      descriptor: 'bare',
    },
    {
      name: `data/${ns}/loot_table/blocks/glow.json`,
      data: json({ type: 'minecraft:block', pools: [] }),
    },
    {
      name: `data/${ns}/tags/block/glowing.json`,
      data: json({ values: ['minecraft:stone', `${ns}:glow`] }),
      method: 0,
      descriptor: 'none',
    },
  ];
}

/** The made-up mod as a jar. */
export function madeUpModJar(): Uint8Array {
  return jarOf(madeUpModEntries(), 'MSM made-up mod');
}

/** The made-up mod with made-up signature files, as a signed jar lists them. */
export function madeUpSignedModJar(): Uint8Array {
  const entries = madeUpModEntries();
  return jarOf([
    entries[0] as MadeUpEntry,
    { name: 'META-INF/MSMMADE.SF', data: strToU8('Signature-Version: 1.0\r\n\r\n') },
    { name: 'META-INF/MSMMADE.RSA', data: new Uint8Array([0x30, 0x82, 1, 2, 3]) },
    ...entries.slice(1),
  ]);
}

/** The made-up NeoForge mod's nested jar's path (NeoForge's jar-in-jar folder, B1400 S7). */
export const MADE_UP_NEOFORGE_NESTED = 'META-INF/jarjar/made-up-nested-neo.jar';

/**
 * The entries of a made-up NeoForge mod (ADR 0159 D7; B1416), as NeoForge's tooling lays a jar
 * out: `META-INF/neoforge.mods.toml`, an access transformer, a nested jar under
 * `META-INF/jarjar/` (stored) listed in `META-INF/jarjar/metadata.json`, a class, a Mixin
 * configuration, `pack.mcmeta`, and the same pictures, words and data as the Fabric one. MSM's
 * own bytes and words only.
 */
export function madeUpNeoForgeModEntries(): MadeUpEntry[] {
  const ns = MADE_UP_MOD_NS;
  const own = madeUpModEntries().filter(
    (entry) => entry.name.startsWith('assets/') || entry.name.startsWith('data/'),
  );
  return [
    { name: 'META-INF/MANIFEST.MF', data: strToU8('Manifest-Version: 1.0\r\n\r\n') },
    {
      name: 'META-INF/neoforge.mods.toml',
      data: strToU8(
        [
          'modLoader = "javafml"',
          'loaderVersion = "[1,)"',
          'license = "MIT"',
          '[[mods]]',
          `modId = "${ns}"`,
          'version = "1.0.0"',
          'displayName = "Made-up NeoForge mod"',
          '[[mixins]]',
          `config = "${ns}.mixins.json"`,
          `[[dependencies.${ns}]]`,
          'modId = "neoforge"',
          'type = "required"',
          'versionRange = "[1,)"',
          '',
        ].join('\n'),
      ),
    },
    { name: 'META-INF/accesstransformer.cfg', data: strToU8('# made-up\n'), descriptor: 'bare' },
    {
      name: 'META-INF/jarjar/metadata.json',
      data: json({
        jars: [
          {
            identifier: { group: 'dev.msm.madeup', artifact: 'made-up-nested-neo' },
            version: { range: '[1.0.0,)', artifactVersion: '1.0.0' },
            path: MADE_UP_NEOFORGE_NESTED,
            isObfuscated: false,
          },
        ],
      }),
    },
    {
      name: MADE_UP_NEOFORGE_NESTED,
      data: jarOf([
        {
          name: 'META-INF/neoforge.mods.toml',
          data: strToU8(`modLoader = "javafml"\n[[mods]]\nmodId = "${ns}_nested"\n`),
        },
      ]),
      method: 0,
      descriptor: 'none',
    },
    { name: `${ns}.mixins.json`, data: json({ package: 'dev.msm.madeup.mixin', mixins: [] }) },
    {
      name: 'pack.mcmeta',
      data: json({ pack: { description: 'Made-up NeoForge mod' } }),
      method: 0,
      descriptor: 'none',
    },
    { name: 'dev/msm/madeup/Init.class', data: MADE_UP_CLASS, descriptor: 'bare' },
    ...own,
  ];
}

/** The made-up NeoForge mod as a jar. */
export function madeUpNeoForgeModJar(): Uint8Array {
  return jarOf(madeUpNeoForgeModEntries(), 'MSM made-up NeoForge mod');
}

/** The made-up NeoForge mod with made-up signature files (the spike found no signed one, S11). */
export function madeUpSignedNeoForgeModJar(): Uint8Array {
  const entries = madeUpNeoForgeModEntries();
  return jarOf([
    entries[0] as MadeUpEntry,
    { name: 'META-INF/MSMNEO.SF', data: strToU8('Signature-Version: 1.0\r\n\r\n') },
    { name: 'META-INF/MSMNEO.EC', data: new Uint8Array([0x30, 0x82, 4, 5, 6]) },
    ...entries.slice(1),
  ]);
}

/** A Modrinth pin as an add-on's base names one (`ModrinthModFile` of `@msm/interop`). */
export interface MadeUpPin {
  readonly projectId: string;
  readonly versionId: string;
  readonly title: string;
  readonly fileName: string;
  readonly url: string;
  readonly sha1: string;
  readonly sha512: string;
  readonly size: number;
}

/**
 * The made-up mod as a Modrinth-pinned base (ADR 0151 D11, F17; B1350): the jar a test serves
 * itself in place of Modrinth's CDN, and the pin that names it. The ids and address are made up;
 * nothing is fetched from anywhere.
 */
export function madeUpPinnedBase(): { jar: Uint8Array; pin: MadeUpPin } {
  const jar = madeUpModJar();
  const hash = (name: 'sha1' | 'sha512') => createHash(name).update(jar).digest('hex');
  return {
    jar,
    pin: {
      projectId: 'MSMmadeUp',
      versionId: 'MSMv1000',
      title: 'Made-up mod',
      fileName: 'made-up-1.0.0.jar',
      url: 'https://cdn.modrinth.com/data/MSMmadeUp/versions/MSMv1000/made-up-1.0.0.jar',
      sha1: hash('sha1'),
      sha512: hash('sha512'),
      size: jar.byteLength,
    },
  };
}

/** A made-up jar of `count` entries of `size` bytes each, every one deflated with a descriptor. */
export function bigMadeUpJar(count: number, size: number): Uint8Array {
  const entries: MadeUpEntry[] = [];
  for (let i = 0; i < count; i++) {
    // Random bytes, so deflating does not shrink the entry.
    entries.push({
      name: `data/${MADE_UP_MOD_NS}/blob/${String(i).padStart(3, '0')}.bin`,
      data: new Uint8Array(randomBytes(size)),
    });
  }
  return jarOf(entries);
}
