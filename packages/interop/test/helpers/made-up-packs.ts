/**
 * MSM's own made-up packs, mods and class files for the pack reader's tests (ADR 0151 D2).
 * Every word, picture and byte is written here at test time: no pack, mod or class of anyone
 * else's and nothing of Minecraft's. The format numbers are made up too (no real version has
 * them): the reader names no format, so any number shows it reads the forms.
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';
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

// Made-up Bedrock packs (ADR 0151 R4, B1260): MSM's own manifests, words, pictures, a TGA and an
// Ogg-shaped tone, laid out by the facts' folder and file names (never typed here), so the
// reader is tested with the names the add-on writes with. Nothing of Mojang's or Microsoft's.

/** Made-up UUIDs (version 4 in form, MSM's own digits). */
export const MADE_UP_UUIDS = Object.freeze({
  resources: '0d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b',
  resourcesModule: '1d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b',
  behaviour: '2d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b',
  behaviourModule: '3d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b',
});

/** A made-up manifest's text, with a comment as Bedrock allows. */
export function madeUpBedrockManifest(
  facts: BedrockAddonFacts,
  pack: 'resources' | 'behaviour',
  options: { name?: string; generatedWith?: string; types?: string[] } = {},
): string {
  const uuids =
    pack === 'resources'
      ? [MADE_UP_UUIDS.resources, MADE_UP_UUIDS.resourcesModule]
      : [MADE_UP_UUIDS.behaviour, MADE_UP_UUIDS.behaviourModule];
  const types = options.types ?? [facts.manifest.modules[pack]];
  const manifest = {
    format_version: facts.manifest.formatVersion,
    header: {
      name: options.name ?? (pack === 'resources' ? 'MSM made-up looks' : 'MSM made-up rules'),
      description: 'Made up by MSM for its tests',
      uuid: uuids[0],
      version: [1, 2, 3],
      min_engine_version: [...facts.minEngineVersion],
    },
    modules: types.map((type, index) => ({
      type,
      uuid: index === 0 ? uuids[1] : `4d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2${index}`,
      version: [1, 2, 3],
    })),
    ...(options.generatedWith === undefined
      ? {}
      : { metadata: { generated_with: { [options.generatedWith]: ['0.0.1'] } } }),
  };
  return `// MSM made-up manifest\n${JSON.stringify(manifest, null, 2)}\n`;
}

/** Options of {@link madeUpTga}. */
export interface MadeUpTgaOptions {
  depth?: 24 | 32;
  rle?: boolean;
  /** Rows from the top (the descriptor's bit 5); from the bottom by default. */
  fromTop?: boolean;
  /** Pixels from the right (bit 4). */
  fromRight?: boolean;
  /** Another image type (1 colour-mapped, 3 greyscale) for the refusals. */
  imageType?: number;
  /** Bits a pixel written in the header, over `depth`. */
  headerDepth?: number;
}

/** The made-up picture's RGBA pixel at a place: its own pattern of MSM's. */
export function madeUpPixel(x: number, y: number): [number, number, number, number] {
  return [(x * 40 + 10) & 0xff, (y * 60 + 20) & 0xff, ((x + y) * 25 + 5) & 0xff, 200 + x];
}

/** A made-up TGA picture of `madeUpPixel`'s pattern (alpha 255 at 24 bits). */
export function madeUpTga(
  width: number,
  height: number,
  options: MadeUpTgaOptions = {},
): Uint8Array {
  const depth = options.depth ?? 32;
  const id = strToU8('MSM');
  const header = new Uint8Array(18);
  header[0] = id.length;
  header[2] = options.imageType ?? (options.rle === true ? 10 : 2);
  header[12] = width & 0xff;
  header[13] = width >> 8;
  header[14] = height & 0xff;
  header[15] = height >> 8;
  header[16] = options.headerDepth ?? depth;
  header[17] =
    (depth === 32 ? 8 : 0) |
    (options.fromTop === true ? 0x20 : 0) |
    (options.fromRight === true ? 0x10 : 0);
  const stored: number[][] = [];
  for (let row = 0; row < height; row += 1) {
    const y = options.fromTop === true ? row : height - 1 - row;
    for (let column = 0; column < width; column += 1) {
      const x = options.fromRight === true ? width - 1 - column : column;
      const [r, g, b, a] = madeUpPixel(x, y);
      stored.push(depth === 32 ? [b, g, r, a] : [b, g, r]);
    }
  }
  const body: number[] = [];
  if (options.rle === true) {
    // Runs of equal pixels as run packets, the rest as raw packets of up to 128.
    let at = 0;
    while (at < stored.length) {
      let run = 1;
      while (
        at + run < stored.length &&
        run < 128 &&
        stored[at + run]?.join() === stored[at]?.join()
      )
        run += 1;
      if (run > 1) {
        body.push(0x80 | (run - 1), ...(stored[at] as number[]));
        at += run;
        continue;
      }
      let raw = 1;
      while (
        at + raw < stored.length &&
        raw < 128 &&
        stored[at + raw]?.join() !== stored[at + raw - 1]?.join()
      )
        raw += 1;
      body.push(raw - 1);
      for (let n = 0; n < raw; n += 1) body.push(...(stored[at + n] as number[]));
      at += raw;
    }
  } else {
    for (const pixel of stored) body.push(...pixel);
  }
  const out = new Uint8Array(header.length + id.length + body.length);
  out.set(header, 0);
  out.set(id, header.length);
  out.set(body, header.length + id.length);
  return out;
}

/** Bytes shaped like an Ogg file's start (MSM's own made-up tone; not real audio). */
export function madeUpOgg(seed = 1): Uint8Array {
  const out = new Uint8Array(64);
  out.set(strToU8('OggS'), 0);
  for (let index = 4; index < out.length; index += 1) out[index] = (index * 7 + seed) & 0xff;
  return out;
}

/** A path of the facts' resource folders with a file name. */
function at(folder: string, name: string): string {
  return `${folder}/${name}`;
}

/** The facts' file forms and language codes the made-up packs use. */
export function madeUpBedrockForms(facts: BedrockAddonFacts): {
  png: string;
  tga: string;
  ogg: string;
  other: string;
  english: string;
  norwegian: string;
} {
  const reading = facts.reading;
  if (reading === undefined) throw new Error('The facts have no reading part.');
  const png = reading.javaPictureForm;
  const ogg = reading.javaSoundForms[0] as string;
  return {
    png,
    tga: reading.pictureForms.find((form) => form !== png) as string,
    ogg,
    other: facts.sounds.fileForms.find((form) => !reading.javaSoundForms.includes(form)) as string,
    english: facts.languages.fromJava.en_us as string,
    norwegian: facts.languages.fromJava.no_no as string,
  };
}

/**
 * The path of a made-up pack's icon: the facts' own (a PNG), or the same name with the TGA form
 * (B1353, ADR 0151 F23).
 */
export function madeUpBedrockIconPath(facts: BedrockAddonFacts, form: 'png' | 'tga'): string {
  const icon = facts.paths.icon;
  if (form === 'png') return icon;
  const dot = icon.lastIndexOf('.');
  return `${dot <= 0 ? icon : icon.slice(0, dot)}${madeUpBedrockForms(facts).tga}`;
}

/**
 * A made-up Bedrock resource pack laid out by the facts. `iconForm` `tga` gives it a TGA icon of
 * `madeUpPixel`'s pattern (4 by 4) in place of the PNG one.
 */
export function madeUpBedrockResourcePack(
  facts: BedrockAddonFacts,
  options: { generatedWith?: string; iconForm?: 'png' | 'tga' } = {},
): MadeUpFiles {
  const r = facts.paths.resources;
  const f = madeUpBedrockForms(facts);
  const lang = facts.paths.extensions.lang;
  const fields = facts.textures.listFields;
  const flip = facts.textures.flipbook;
  const { iconForm = 'png', ...manifestOptions } = options;
  return {
    [facts.paths.manifest]: madeUpBedrockManifest(facts, 'resources', manifestOptions),
    [madeUpBedrockIconPath(facts, iconForm)]: iconForm === 'tga' ? madeUpTga(4, 4) : makePng(4, 4),
    [facts.paths.languagesList]: jsonText([f.english, f.norwegian]),
    [`${facts.paths.texts}/${f.english}${lang}`]:
      '## MSM made-up words\npack.name=MSM made-up looks\ntile.msm_made_up:soft_stone.name=Soft stone\t## a note\n',
    [`${facts.paths.texts}/${f.norwegian}${lang}`]:
      'tile.msm_made_up:soft_stone.name=Myk stein\r\n',
    [at(r.blockTextures, `soft_stone${f.png}`)]: makePng(16, 16),
    [at(r.blockTextures, `msm_tile${f.tga}`)]: madeUpTga(2, 2),
    [at(r.blockTextures, `glow_stone_msm${f.png}`)]: makePng(16, 32),
    [at(r.itemTextures, `soft_lump${f.png}`)]: makePng(16, 16),
    [at(r.entityTextures, `msm_critter/critter${f.png}`)]: makePng(8, 8),
    [r.terrainTextureList]: jsonText({
      [fields.packName]: 'msm_made_up',
      [fields.atlas]: facts.textures.atlases.terrain,
      [fields.data]: {
        soft_stone: { textures: at(r.blockTextures, 'soft_stone') },
        msm_tile: { textures: [at(r.blockTextures, 'msm_tile')] },
      },
    }),
    [r.itemTextureList]: jsonText({
      [fields.packName]: 'msm_made_up',
      [fields.atlas]: facts.textures.atlases.item,
      [fields.data]: { soft_lump: { textures: at(r.itemTextures, 'soft_lump') } },
    }),
    [r.flipbookList]: jsonText([
      {
        [flip.texture]: at(r.blockTextures, 'glow_stone_msm'),
        [flip.tile]: 'glow_stone_msm',
        [flip.ticksPerFrame]: 4,
        blend_frames: false,
      },
    ]),
    [r.soundDefinitions]: jsonText({
      format_version: facts.formatVersions.sound_definitions,
      sound_definitions: {
        'msm_made_up.tone': {
          category: 'block',
          sounds: [at(r.sounds, 'msm/tone'), { name: at(r.sounds, 'msm/beep'), volume: 0.5 }],
        },
      },
    }),
    [at(r.sounds, `msm/tone${f.ogg}`)]: madeUpOgg(1),
    [at(r.sounds, `msm/beep${f.other}`)]: strToU8('RIFF MSM made-up'),
    [at(r.animations, 'msm.animation.json')]: jsonText({ format_version: '1.8.0' }),
  };
}

/** A made-up Bedrock behaviour pack laid out by the facts. */
export function madeUpBedrockBehaviourPack(facts: BedrockAddonFacts): MadeUpFiles {
  const b = facts.paths.behaviour;
  const reading = facts.reading;
  if (reading === undefined) throw new Error('The facts have no reading part.');
  const scriptType = Object.keys(reading.moduleTypes).find(
    (type) =>
      reading.moduleTypes[type] === 'behaviour' && type !== facts.manifest.modules.behaviour,
  );
  return {
    [facts.paths.manifest]: madeUpBedrockManifest(facts, 'behaviour', {
      types: [facts.manifest.modules.behaviour, ...(scriptType === undefined ? [] : [scriptType])],
    }),
    [at(b.blocks, 'soft_stone.json')]: jsonText({ msm: 'made up' }),
    [at(b.items, 'soft_lump.json')]: jsonText({ msm: 'made up' }),
    [at(b.entities, 'critter.json')]: jsonText({ msm: 'made up' }),
    [at(b.functions, 'hello.mcfunction')]: 'say MSM made-up words\n',
    [at(reading.behaviourFolders.scripts, 'main.js')]: '// MSM made-up script, never run\n',
  };
}
