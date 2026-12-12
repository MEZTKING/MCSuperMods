/**
 * MSM's own made-up packs, mods and class files for the pack reader's tests (ADR 0151 D2).
 * Every word, picture and byte is written here at test time: no pack, mod or class of anyone
 * else's and nothing of Minecraft's. The format numbers are made up too (no real version has
 * them): the reader names no format, so any number shows it reads the forms.
 */

import { strToU8, zipSync } from 'fflate';
import type { PackFolderItem, PackFolderReader, RangeReader } from '../../src/index';
import { makePng } from './synthetic-jar';

/** Made-up formats: no Minecraft version has these numbers. */
export const MADE_UP_FORMATS = Object.freeze({
  data: 9001,
  resource: 8001,
  older: 7001,
});

/** Files by path, as text or bytes. */
export type MadeUpFiles = Record<string, string | Uint8Array>;

function bytesOf(value: string | Uint8Array): Uint8Array {
  return typeof value === 'string' ? strToU8(value) : value;
}

/** A zip of the files, in the order given. */
export function zipOf(files: MadeUpFiles): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  for (const [path, value] of Object.entries(files)) input[path] = bytesOf(value);
  return zipSync(input, { level: 6 });
}

/** A range reader over bytes in memory. */
export function rangeOf(bytes: Uint8Array): RangeReader {
  return async (offset, length) => bytes.slice(offset, offset + length);
}

/** JSON text of a value. */
export function jsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** A made-up data pack with a recipe, a tag, a function and a picture-free tree. */
export function madeUpDataPack(format = MADE_UP_FORMATS.data): MadeUpFiles {
  return {
    'pack.mcmeta': jsonText({ pack: { pack_format: format, description: 'MSM made-up pack' } }),
    'data/msm_made_up/recipe/plank_cake.json': jsonText({ type: 'minecraft:crafting_shapeless' }),
    'data/msm_made_up/tags/item/soft_things.json': jsonText({ values: [] }),
    'data/msm_made_up/function/hello.mcfunction': 'say MSM made-up words\n',
  };
}

/** A made-up resource pack with a picture, words and a pack picture. */
export function madeUpResourcePack(format = MADE_UP_FORMATS.resource): MadeUpFiles {
  return {
    'pack.mcmeta': jsonText({ pack: { pack_format: format, description: 'MSM made-up looks' } }),
    'pack.png': makePng(4, 4),
    'assets/msm_made_up/textures/block/soft_stone.png': makePng(2, 2),
    'assets/msm_made_up/lang/en_gb.json': jsonText({
      'block.msm_made_up.soft_stone': 'Soft stone',
    }),
  };
}

/** The files put below one folder, as a zip of a pack's folder holds them. */
export function inFolder(folder: string, files: MadeUpFiles): MadeUpFiles {
  const out: MadeUpFiles = {};
  for (const [path, value] of Object.entries(files)) out[`${folder}/${path}`] = value;
  return out;
}

/** Writes a class file byte by byte: a constant pool, no code anyone else wrote. */
export interface MadeUpClass {
  /** The class's binary name (`msm/made_up/mixin/SoftMixin`). */
  name: string;
  /** Classes named by `@Mixin(value = {...})`, binary names. */
  mixinValue?: string[];
  /** Names given by `@Mixin(targets = {...})`, as written. */
  mixinTargets?: string[];
  /** Puts the annotation in `RuntimeVisibleAnnotations` instead of the invisible one. */
  visible?: boolean;
  /** Another annotation before `@Mixin` with a nested annotation inside, to be stepped over. */
  otherAnnotation?: boolean;
}

class ByteWriter {
  readonly parts: number[] = [];
  u1(value: number): this {
    this.parts.push(value & 0xff);
    return this;
  }
  u2(value: number): this {
    return this.u1(value >>> 8).u1(value);
  }
  u4(value: number): this {
    return this.u2(value >>> 16).u2(value & 0xffff);
  }
  bytes(values: Iterable<number>): this {
    for (const value of values) this.u1(value);
    return this;
  }
  get length(): number {
    return this.parts.length;
  }
  done(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

/** A class file holding the names asked for, a long constant, a field and a method with code. */
export function madeUpClassFile(spec: MadeUpClass): Uint8Array {
  const pool: Uint8Array[] = [];
  let slots = 1;
  const utf8Slots = new Map<string, number>();
  const utf8 = (value: string): number => {
    const known = utf8Slots.get(value);
    if (known !== undefined) return known;
    const bytes = strToU8(value);
    pool.push(new ByteWriter().u1(1).u2(bytes.length).bytes(bytes).done());
    utf8Slots.set(value, slots);
    return slots++;
  };
  const classRef = (name: string): number => {
    const nameIndex = utf8(name);
    pool.push(new ByteWriter().u1(7).u2(nameIndex).done());
    return slots++;
  };
  const thisClass = classRef(spec.name);
  const superClass = classRef('java/lang/Object');
  // A long takes two slots: the reader must count it so.
  pool.push(new ByteWriter().u1(5).u4(0x01020304).u4(0x05060708).done());
  slots += 2;
  const integer = slots;
  pool.push(new ByteWriter().u1(3).u4(42).done());
  slots += 1;
  const fieldName = utf8('softness');
  const fieldType = utf8('I');
  const methodName = utf8('makeSofter');
  const methodType = utf8('()V');
  const code = utf8('Code');

  const annotations = new ByteWriter();
  let count = 0;
  if (spec.otherAnnotation === true) {
    count += 1;
    annotations
      .u2(utf8('Lmsm/made_up/Note;'))
      .u2(2)
      .u2(utf8('value'))
      .u1('s'.charCodeAt(0))
      .u2(utf8('MSM made-up note'))
      .u2(utf8('inner'))
      .u1('@'.charCodeAt(0))
      .u2(utf8('Lmsm/made_up/Inner;'))
      .u2(1)
      .u2(utf8('value'))
      .u1('c'.charCodeAt(0))
      .u2(utf8('Lmsm/made_up/NotATarget;'));
  }
  if (spec.mixinValue !== undefined || spec.mixinTargets !== undefined) {
    count += 1;
    const pairs = (spec.mixinValue ? 1 : 0) + (spec.mixinTargets ? 1 : 0) + 1;
    annotations.u2(utf8('Lorg/spongepowered/asm/mixin/Mixin;')).u2(pairs);
    if (spec.mixinValue) {
      annotations.u2(utf8('value')).u1('['.charCodeAt(0)).u2(spec.mixinValue.length);
      for (const target of spec.mixinValue) {
        annotations.u1('c'.charCodeAt(0)).u2(utf8(`L${target};`));
      }
    }
    if (spec.mixinTargets) {
      annotations.u2(utf8('targets')).u1('['.charCodeAt(0)).u2(spec.mixinTargets.length);
      for (const target of spec.mixinTargets) annotations.u1('s'.charCodeAt(0)).u2(utf8(target));
    }
    annotations.u2(utf8('priority')).u1('I'.charCodeAt(0)).u2(integer);
  }
  const annotationName = utf8(
    spec.visible === true ? 'RuntimeVisibleAnnotations' : 'RuntimeInvisibleAnnotations',
  );
  const annotationBody = new ByteWriter().u2(count).bytes(annotations.parts).done();

  const out = new ByteWriter().u4(0xcafebabe).u2(0).u2(69).u2(slots);
  for (const entry of pool) out.bytes(entry);
  out.u2(0x0021).u2(thisClass).u2(superClass).u2(0); // Public, no interfaces.
  out.u2(1).u2(0x0002).u2(fieldName).u2(fieldType).u2(0); // One field.
  // One method whose Code attribute holds made-up bytes that the reader must step over.
  const madeUpCode = strToU8('MSM made-up bytes, not code anyone wrote');
  out.u2(1).u2(0x0001).u2(methodName).u2(methodType).u2(1).u2(code).u4(madeUpCode.length);
  out.bytes(madeUpCode);
  out.u2(count === 0 ? 0 : 1);
  if (count > 0) out.u2(annotationName).u4(annotationBody.length).bytes(annotationBody);
  return out.done();
}

/** A made-up Fabric mod's files: metadata, a Mixin configuration, classes, content, a nested jar. */
export function madeUpFabricMod(): MadeUpFiles {
  return {
    'fabric.mod.json': jsonText({
      schemaVersion: 1,
      id: 'msm_made_up',
      version: '1.2.3',
      name: 'MSM Made-up Mod',
      description: 'A mod MSM wrote for its tests.',
      authors: ['MSM', { name: 'Test Helper', contact: { homepage: 'https://example.invalid' } }],
      contact: { homepage: 'https://example.invalid/mod', sources: 'https://example.invalid/src' },
      license: 'MIT',
      icon: { '16': 'assets/msm_made_up/icon_16.png', '64': 'assets/msm_made_up/icon_64.png' },
      environment: '*',
      entrypoints: {
        main: ['msm.made_up.MadeUpMod'],
        client: [{ adapter: 'kotlin', value: 'msm.made_up.MadeUpClient' }],
        'msm-extra': ['msm.made_up.Extra::hook'],
      },
      mixins: [
        'msm_made_up.mixins.json',
        { config: 'msm_made_up.client.mixins.json', environment: 'client' },
      ],
      accessWidener: 'msm_made_up.accesswidener',
      depends: { fabricloader: '>=0.1', minecraft: ['~1.0', '~2.0'], 'msm-library': '*' },
      recommends: { 'msm-helper': '*' },
      suggests: { 'msm-extra': '>=1' },
      breaks: { 'msm-old': '<1' },
      jars: [{ file: 'META-INF/jars/msm-library.jar' }],
    }),
    'msm_made_up.mixins.json': jsonText({
      required: true,
      package: 'msm.made_up.mixin',
      mixins: ['SoftStoneMixin'],
      client: ['SoftScreenMixin'],
      server: [],
    }),
    'msm_made_up.accesswidener': 'accessWidener v2 named\n',
    'msm/made_up/MadeUpMod.class': madeUpClassFile({ name: 'msm/made_up/MadeUpMod' }),
    'msm/made_up/mixin/SoftStoneMixin.class': madeUpClassFile({
      name: 'msm/made_up/mixin/SoftStoneMixin',
      mixinValue: ['msm/made_up/target/Stone', 'msm/made_up/target/Stone$Inner'],
      otherAnnotation: true,
    }),
    'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\n',
    'META-INF/jars/msm-library.jar': zipOf({ 'fabric.mod.json': jsonText({ id: 'msm-library' }) }),
    'assets/msm_made_up/icon_64.png': makePng(8, 8),
    'assets/msm_made_up/lang/en_gb.json': jsonText({
      'block.msm_made_up.soft_stone': 'Soft stone',
    }),
    'data/msm_made_up/loot_table/blocks/soft_stone.json': jsonText({ pools: [] }),
  };
}

/** A made-up NeoForge mod's files. */
export function madeUpNeoForgeMod(): MadeUpFiles {
  return {
    'META-INF/neoforge.mods.toml': [
      '# MSM made-up mod',
      'modLoader = "javafml" # the loader',
      'loaderVersion = "[1,)"',
      "license = 'MIT'",
      'issueTrackerURL = "https://example.invalid/issues"',
      '',
      '[[mods]]',
      'modId = "msm_made_up_neo"',
      'version = "4.5.6"',
      'displayName = "MSM \\"Neo\\" Mod"',
      'authors = "MSM"',
      'description = """',
      'A made-up mod',
      'over two lines with a [bracket] and a # hash."""',
      'logoFile = "msm_logo.png"',
      '',
      '[[dependencies.msm_made_up_neo]]',
      'modId = "neoforge"',
      'type = "required"',
      'versionRange = "[1,)"',
      'sides = ["CLIENT", "SERVER"]',
      '',
      '[mc-publish]',
      'loaders = { list = ["neoforge"], note = "]" }',
      '',
    ].join('\n'),
    'msm/made_up/neo/NeoMod.class': madeUpClassFile({ name: 'msm/made_up/neo/NeoMod' }),
    'assets/msm_made_up_neo/lang/en_gb.json': jsonText({ 'item.msm_made_up_neo.thing': 'Thing' }),
  };
}

/** A folder held in memory, with links: `links` maps a path to the real path it leads to. */
export function memoryFolder(
  root: string,
  files: MadeUpFiles,
  links: Record<string, string> = {},
): PackFolderReader & { reads: string[] } {
  const contents = new Map<string, Uint8Array>();
  for (const [path, value] of Object.entries(files))
    contents.set(`${root}/${path}`, bytesOf(value));
  const resolve = (absPath: string): string => {
    let path = absPath.replace(/\/+$/, '');
    for (let hop = 0; hop < 40; hop += 1) {
      let changed = false;
      for (const [link, target] of Object.entries(links)) {
        const from = `${root}/${link}`;
        if (path === from || path.startsWith(`${from}/`)) {
          path = target + path.slice(from.length);
          changed = true;
        }
      }
      if (!changed) break;
    }
    return path;
  };
  const isDir = (path: string): boolean => {
    for (const file of contents.keys()) if (file.startsWith(`${path}/`)) return true;
    return false;
  };
  const reads: string[] = [];
  return {
    reads,
    async list(absDir) {
      const dir = resolve(absDir);
      const names = new Set<string>();
      for (const file of contents.keys()) {
        if (file.startsWith(`${dir}/`))
          names.add(file.slice(dir.length + 1).split('/')[0] as string);
      }
      const prefix = `${absDir.replace(/\/+$/, '')}/`;
      for (const link of Object.keys(links)) {
        const full = `${root}/${link}`;
        if (full.startsWith(prefix) && !full.slice(prefix.length).includes('/')) {
          names.add(full.slice(prefix.length));
        }
      }
      const items: PackFolderItem[] = [];
      for (const name of names) {
        const real = resolve(`${dir}/${name}`);
        const bytes = contents.get(real);
        if (bytes !== undefined) items.push({ name, kind: 'file', size: bytes.byteLength });
        else if (isDir(real)) items.push({ name, kind: 'directory', size: 0 });
        else items.push({ name, kind: 'other', size: 0 });
      }
      return items;
    },
    async realpath(absPath) {
      const real = resolve(absPath);
      if (!contents.has(real) && !isDir(real)) throw new Error('ENOENT');
      return real;
    },
    async readFile(absPath, maxBytes) {
      reads.push(absPath);
      const bytes = contents.get(absPath);
      if (bytes === undefined) throw new Error('ENOENT');
      if (bytes.byteLength > maxBytes) throw new Error('too large');
      return bytes;
    },
  };
}

// Made-up Modrinth modpacks (`.mrpack`, ADR 0151 R3, B1259): MSM's own index, names, hashes and
// files. The Minecraft and loader versions are made up as well; tests pass the targets they plan
// against, so no real version is named here.

/** A Minecraft version made up for the modpack tests. */
export const MADE_UP_GAME = 'msm-made-up-9';

/** A Fabric Loader version made up for the modpack tests. */
export const MADE_UP_LOADER = '0.0.1-msm';

/** One made-up index file entry, in the format's words. */
export interface MadeUpMrpackFile {
  path: string;
  hashes?: Record<string, string>;
  env?: Record<string, string>;
  downloads?: string[];
  fileSize?: number;
  [extra: string]: unknown;
}

/** A made-up SHA-1 and SHA-512 from one hex digit. */
export function madeUpHashes(digit: string): { sha1: string; sha512: string } {
  return { sha1: digit.repeat(40), sha512: digit.repeat(128) };
}

/** A made-up file on Modrinth's file host. */
export function madeUpModrinthFile(
  name: string,
  digit: string,
  env?: Record<string, string>,
): MadeUpMrpackFile {
  return {
    path: `mods/${name}.jar`,
    hashes: madeUpHashes(digit),
    ...(env === undefined ? {} : { env }),
    downloads: [
      `https://cdn.modrinth.com/data/MsmMadeU${digit}/versions/MsmVers${digit}/${name}.jar`,
    ],
    fileSize: 1000 + name.length,
  };
}

/** Options of {@link madeUpMrpack}. */
export interface MadeUpMrpackOptions {
  /** The index's fields over the defaults (`dependencies` replaces them whole). */
  index?: Record<string, unknown>;
  /** The index's files; one Modrinth mod when left out. */
  files?: MadeUpMrpackFile[];
  /** Files below `overrides/`, `client-overrides/` and `server-overrides/`, by side. */
  overrides?: { both?: MadeUpFiles; client?: MadeUpFiles; server?: MadeUpFiles };
  /** More files beside the index. */
  extra?: MadeUpFiles;
  /** Leaves the index out. */
  noIndex?: boolean;
}

/** A made-up modpack's files: the index and its overrides. */
export function madeUpMrpack(options: MadeUpMrpackOptions = {}): MadeUpFiles {
  const index = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: '1.0.0',
    name: 'MSM made-up modpack',
    summary: 'Soft stone and made-up mods',
    files: options.files ?? [madeUpModrinthFile('msm-soft-stone', 'a')],
    dependencies: { minecraft: MADE_UP_GAME, 'fabric-loader': MADE_UP_LOADER },
    ...options.index,
  };
  const out: MadeUpFiles =
    options.noIndex === true ? {} : { 'modrinth.index.json': jsonText(index) };
  const folders = { both: 'overrides', client: 'client-overrides', server: 'server-overrides' };
  for (const side of ['both', 'client', 'server'] as const) {
    Object.assign(out, inFolder(folders[side], options.overrides?.[side] ?? {}));
  }
  return { ...out, ...options.extra };
}

/** A made-up modpack's overrides: a setting file, a mod jar, packs zipped and unpacked. */
export function madeUpOverrides(): { both: MadeUpFiles; client: MadeUpFiles; server: MadeUpFiles } {
  return {
    both: {
      'config/msm-soft-stone.toml': 'softness = 3\n',
      'mods/msm-own-helper.jar': zipOf(madeUpFabricMod()),
      'datapacks/msm-made-up-data.zip': zipOf(madeUpDataPack()),
      ...inFolder('resourcepacks/MSM looks', madeUpResourcePack()),
    },
    client: {
      'options.txt': 'msmMadeUp:true\n',
      'resourcepacks/msm-made-up-looks.zip': zipOf(madeUpResourcePack()),
      'shaderpacks/msm-made-up-shader/shaders/msm.fsh': '// MSM made-up shader\n',
    },
    server: {
      'server.properties': 'motd=MSM made-up server\n',
      ...inFolder('saves/world/datapacks/msm-world-data', madeUpDataPack()),
    },
  };
}
