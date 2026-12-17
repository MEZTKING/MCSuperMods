/**
 * Pictures: `terrain_texture.json`, `item_texture.json`, `flipbook_textures.json` and the
 * pictures themselves (ADR 0155 D6, D10, A3; B1304).
 *
 * What the part copies, each project picture once a folder:
 *
 * - every `picture` entry of an element that goes, under the facts' block or item pictures
 *   folder (`textures/blocks/<ns>/<path>`, the Java path's leading `block/` or `item/` dropped;
 *   kept when two pictures would meet on one path), listed by its short name in its texture
 *   list;
 * - every project picture a block or item file names by a `picture` reference, in the list of
 *   that file's kind;
 * - every picture a client entity of an element that goes names by path (a mob's picture,
 *   `textures/entity/<ns>/<path without entity/>`, B1308), copied to that path: a client entity
 *   names its pictures by path, not by a list's short name, so no entry asks for it;
 * - every picture a Bedrock file of your own names (a texture or flipbook list of your own, a mob
 *   look of your own), at the path it names, from the project picture Bring in placed for it
 *   (`assets/<ns>/textures/<block|item|entity>/<path>.png`, FX11); a name with no such picture
 *   is Bedrock's own and is left to the game;
 * - a flipbook for every block picture with Java's `animation` in the `.mcmeta` beside it, and
 *   for every `flipbook` entry (`flipbook.ts`); an item picture that moves on Java shows its first
 *   frame, named.
 *
 * Two pictures with one short name in one list are both named, and the first by path is kept.
 *
 * Owner: B1304; pictures your own files name FX11.
 */

import type { BedrockLeftOut, BedrockLeftOutReason, Json } from '@msm/plugin-api';
import { isBedrockRef } from '@msm/plugin-api';
import { comparePaths } from '../../zip';
import { animationOf, flipbookOf, pngSize } from '../flipbook';
import { decodePng, encodePng } from '../icon';
import { bedrockPictureName, picturePath } from '../identifiers';
import type {
  BedrockAddonInput,
  BedrockElementRef,
  BedrockPartContext,
  BedrockPartFile,
  BedrockPartResult,
} from '../index';
import { jsonBytes } from '../lists';
import { BEDROCK_FILE_KIND, parseBedrockJson } from '../own-files';

type List = 'terrain' | 'item';

/** One use of a picture by an element. */
interface Use {
  element: BedrockElementRef;
  list: List;
  name: string;
  java: string;
}

const keyOf = (ref: BedrockElementRef): string => `${ref.kind}|${ref.id}`;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The namespace and the path under `textures/` of a project picture's path. */
function splitPicture(java: string): { namespace: string; path: string } | undefined {
  const match = /^assets\/([^/]+)\/textures\/(.+)\.png$/.exec(java);
  return match === null ? undefined : { namespace: match[1] ?? '', path: match[2] ?? '' };
}

/** Every `picture` reference in a JSON value. */
function pictureRefs(value: Json, out: string[]): void {
  if (isBedrockRef(value)) {
    if (value.$msm.ref === 'picture' && typeof value.$msm.java === 'string') {
      out.push(value.$msm.java);
    }
    return;
  }
  if (Array.isArray(value)) for (const item of value) pictureRefs(item, out);
  else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) pictureRefs(item, out);
  }
}

/** Every path a list's `textures` value names: a string, a list, or objects with `path` or `variations`. */
function listedPaths(value: Json | undefined, out: string[], depth = 0): void {
  if (depth > 4 || value === undefined || value === null) return;
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) listedPaths(item, out, depth + 1);
  else if (typeof value === 'object') {
    listedPaths(value.path, out, depth + 1);
    listedPaths(value.variations, out, depth + 1);
  }
}

/**
 * The picture paths a Bedrock file of your own names (FX11): the short names' pictures of a
 * texture list of your own, a flipbook list's pictures and a mob look's pictures.
 */
function ownPictures(
  path: string,
  json: Json | undefined,
  facts: BedrockAddonInput['facts'],
): string[] {
  const r = facts.paths.resources;
  const out: string[] = [];
  if (json === null || typeof json !== 'object') return out;
  if (path === r.terrainTextureList || path === r.itemTextureList) {
    const data = Array.isArray(json) ? undefined : json[facts.textures.listFields.data];
    if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
      for (const value of Object.values(data)) {
        const entry = value !== null && typeof value === 'object' && !Array.isArray(value);
        listedPaths(entry ? value.textures : value, out);
      }
    }
  } else if (path === r.flipbookList && Array.isArray(json)) {
    for (const item of json) {
      if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
      listedPaths(item[facts.textures.flipbook.texture], out);
    }
  } else if (path.startsWith(`${r.clientEntities}/`) && !Array.isArray(json)) {
    const body = json['minecraft:client_entity'];
    const textures = (body as { description?: { textures?: Json } } | undefined)?.description
      ?.textures;
    if (textures !== null && typeof textures === 'object' && !Array.isArray(textures)) {
      listedPaths(Object.values(textures), out);
    }
  }
  return out;
}

/** The first frame of an animated picture's sheet (frames as tall as the picture is wide). */
function firstFrame(bytes: Uint8Array): Uint8Array | undefined {
  try {
    const picture = decodePng(bytes);
    if (picture.height <= picture.width) return undefined;
    const side = picture.width;
    return encodePng({
      width: side,
      height: side,
      pixels: picture.pixels.slice(0, side * side * 4),
    });
  } catch {
    return undefined;
  }
}

/** Pictures: the texture lists, the flipbooks and the picture files of what goes. */
export function buildPictures(
  input: BedrockAddonInput,
  context: BedrockPartContext,
): BedrockPartResult {
  const { facts } = input;
  const folders = facts.paths.resources;
  const fields = facts.textures.listFields;
  const assets = new Map(input.assets.map((asset) => [asset.path, asset.bytes]));
  const build = context.mode === 'build';
  const files: BedrockPartFile[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const note = (
    element: BedrockElementRef,
    part: string,
    reason: BedrockLeftOutReason,
    words: string,
  ): void => {
    const line = { element, part, reason, words };
    if (
      !leftOut.some(
        (other) =>
          keyOf(other.element) === keyOf(element) && other.part === part && other.words === words,
      )
    ) {
      leftOut.push(line);
    }
  };

  // The uses: entries, references in block and item files, flipbook entries.
  const uses: Use[] = [];
  const moving = new Map<string, BedrockElementRef[]>();
  for (const { element, entry } of context.entries) {
    if (entry.kind === 'picture') {
      uses.push({ element, list: entry.list, name: entry.name, java: entry.java });
    } else if (entry.kind === 'flipbook') {
      uses.push({ element, list: 'terrain', name: entry.name, java: entry.java });
      moving.set(entry.java, [...(moving.get(entry.java) ?? []), element]);
    }
  }
  const going = new Set(context.elements.map((item) => keyOf(item.element)));
  const lowerings = input.elements.filter(
    (item) => item.lowering !== undefined && going.has(keyOf(item.element)),
  );
  const clientEntities: { element: BedrockElementRef; path: string }[] = [];
  const named = new Set<string>();
  for (const item of lowerings) {
    const element = { id: item.element.id, kind: item.element.kind };
    for (const file of item.lowering?.files ?? []) {
      if (item.element.kind === BEDROCK_FILE_KIND && 'text' in file.contents) {
        if (file.pack !== 'resources') continue;
        for (const path of ownPictures(file.path, parseBedrockJson(file.contents.text), facts)) {
          named.add(path);
        }
        continue;
      }
      if (!('json' in file.contents)) continue;
      const json = file.contents.json;
      if (file.pack === 'behaviour') {
        const list: List | undefined = file.path.startsWith(`${facts.paths.behaviour.blocks}/`)
          ? 'terrain'
          : file.path.startsWith(`${facts.paths.behaviour.items}/`)
            ? 'item'
            : undefined;
        if (list === undefined) continue;
        const refs: string[] = [];
        pictureRefs(json, refs);
        for (const java of refs) {
          const path = picturePath(java);
          const name = bedrockPictureName(path, facts.identifiers);
          if (assets.has(path) && name !== undefined)
            uses.push({ element, list, name, java: path });
        }
      } else if (file.path.startsWith(`${folders.clientEntities}/`)) {
        const body = (json as { [key: string]: Json } | null)?.['minecraft:client_entity'];
        const textures = (body as { description?: { textures?: Json } } | undefined)?.description
          ?.textures;
        if (textures === null || typeof textures !== 'object' || Array.isArray(textures)) continue;
        for (const value of Object.values(textures)) {
          if (typeof value === 'string') clientEntities.push({ element, path: value });
        }
      }
    }
  }

  // One file a picture and folder; the leading `block/` or `item/` dropped unless two meet.
  const taken = new Map<string, string>();
  const place = (folder: string, java: string, strip: string): string | undefined => {
    const parts = splitPicture(java);
    if (parts === undefined) return undefined;
    const rest = parts.path.startsWith(strip) ? parts.path.slice(strip.length) : parts.path;
    for (const candidate of [
      `${folder}/${parts.namespace}/${rest}`,
      `${folder}/${parts.namespace}/${parts.path}`,
    ]) {
      const owner = taken.get(candidate);
      if (owner === undefined || owner === java) {
        taken.set(candidate, java);
        return candidate;
      }
    }
    return undefined;
  };
  const written = new Set<string>();
  const write = (path: string, bytes: Uint8Array | undefined, java: string): void => {
    if (written.has(path)) return;
    written.add(path);
    files.push({
      pack: 'resources',
      path: `${path}.png`,
      ...(build && bytes !== undefined ? { bytes } : {}),
      from: { asset: java },
    });
  };

  // Mob pictures, at the path their client entity names.
  for (const { element, path } of clientEntities.sort(
    (a, b) => compare(a.path, b.path) || compare(keyOf(a.element), keyOf(b.element)),
  )) {
    const prefix = `${folders.entityTextures}/`;
    const rest = path.startsWith(prefix) ? path.slice(prefix.length) : undefined;
    const slash = rest?.indexOf('/') ?? -1;
    const found =
      rest === undefined || slash <= 0
        ? undefined
        : [
            `assets/${rest.slice(0, slash)}/textures/entity/${rest.slice(slash + 1)}.png`,
            `assets/${rest.slice(0, slash)}/textures/${rest.slice(slash + 1)}.png`,
          ].find((candidate) => assets.has(candidate));
    const owner = taken.get(path);
    if (found === undefined) {
      note(element, 'its picture', 'missing-name', 'The project has no picture at that place.');
    } else if (owner !== undefined && owner !== found) {
      note(
        element,
        'its picture',
        'identifier-clash',
        `On Bedrock its picture would lie where ${owner} lies.`,
      );
    } else {
      taken.set(path, found);
      write(path, assets.get(found), found);
    }
  }

  // The pictures your own lists and mob looks name (FX11): each at the path named, from the
  // project picture Bring in placed for it (ADR 0151 R4). A name with no such picture is one of
  // Bedrock's own, which the game has, so nothing is said.
  const reserved = facts.identifiers.reserved;
  const javaFolders = facts.reading?.pictureFolders ?? {
    blockTextures: 'block',
    itemTextures: 'item',
    entityTextures: 'entity',
  };
  const byRest = new Map<string, string[]>();
  for (const path of assets.keys()) {
    const match = /^assets\/([^/]+)\/textures\/(.+)\.png$/.exec(path);
    if (match === null || reserved.includes(match[1] ?? '')) continue;
    byRest.set(match[2] ?? '', [...(byRest.get(match[2] ?? '') ?? []), path]);
  }
  const ownNamed: { path: string; java: string }[] = [];
  for (const name of [...named].sort(comparePaths)) {
    const path = name.replace(/\.(png|tga)$/, '');
    const folder = (['blockTextures', 'itemTextures', 'entityTextures'] as const).find((one) =>
      path.startsWith(`${folders[one]}/`),
    );
    if (folder === undefined) continue;
    const rest = path.slice(folders[folder].length + 1);
    const java = javaFolders[folder];
    const slash = rest.indexOf('/');
    const ns = slash > 0 ? rest.slice(0, slash) : '';
    const inside = rest.slice(slash + 1);
    const candidates =
      slash > 0 && !reserved.includes(ns)
        ? [`assets/${ns}/textures/${java}/${inside}.png`, `assets/${ns}/textures/${inside}.png`]
        : [];
    const any = byRest.get(`${java}/${rest}`) ?? [];
    const found =
      candidates.find((candidate) => assets.has(candidate)) ??
      (any.length === 1 ? any[0] : undefined);
    if (found !== undefined) ownNamed.push({ path, java: found });
  }

  // The texture lists.
  const lists: Record<List, Map<string, { java: string; path: string }>> = {
    terrain: new Map(),
    item: new Map(),
  };
  const terrainPath = new Map<string, string>();
  const sorted = [...uses].sort(
    (a, b) =>
      compare(a.list === 'terrain' ? '0' : '1', b.list === 'terrain' ? '0' : '1') ||
      comparePaths(a.java, b.java) ||
      compare(keyOf(a.element), keyOf(b.element)),
  );
  for (const use of sorted) {
    const bytes = assets.get(use.java);
    if (bytes === undefined) {
      note(
        use.element,
        `its picture ${use.java}`,
        'missing-name',
        'The project has no such picture.',
      );
      continue;
    }
    const list = lists[use.list];
    const listed = list.get(use.name);
    if (listed !== undefined && listed.java !== use.java) {
      note(
        use.element,
        `its picture ${use.java}`,
        'identifier-clash',
        `On Bedrock it would have the same name as the picture ${listed.java}.`,
      );
      continue;
    }
    if (listed !== undefined) continue;
    const animation = animationOf(assets.get(`${use.java}.mcmeta`));
    let path: string | undefined;
    if (use.list === 'terrain') {
      path = place(folders.blockTextures, use.java, 'block/');
      if (path !== undefined) {
        terrainPath.set(use.java, path);
        write(path, bytes, use.java);
      }
    } else if (animation === undefined && terrainPath.has(use.java)) {
      path = terrainPath.get(use.java);
    } else {
      path = place(folders.itemTextures, use.java, 'item/');
      if (path !== undefined) {
        const still = animation === undefined || !build ? bytes : (firstFrame(bytes) ?? bytes);
        write(path, still, use.java);
      }
    }
    if (path === undefined) {
      note(
        use.element,
        `its picture ${use.java}`,
        'missing-name',
        'The picture has no place in the add-on.',
      );
      continue;
    }
    list.set(use.name, { java: use.java, path });
  }

  for (const { path, java } of ownNamed) {
    const owner = taken.get(path);
    if (owner !== undefined && owner !== java) continue;
    taken.set(path, java);
    write(path, assets.get(java), java);
  }

  // Item pictures that move on Java stand still; block pictures that move become flipbooks.
  for (const use of uses) {
    if (use.list !== 'item' || lists.item.get(use.name)?.java !== use.java) continue;
    if (animationOf(assets.get(`${use.java}.mcmeta`)) === undefined) continue;
    note(
      use.element,
      `its picture ${use.java}`,
      'no-component',
      'Item pictures do not move on Bedrock, so it shows its first frame.',
    );
  }
  const flipbooks: { [key: string]: Json }[] = [];
  for (const [name, { java, path }] of [...lists.terrain.entries()].sort((a, b) =>
    compare(a[0], b[0]),
  )) {
    const animation = animationOf(assets.get(`${java}.mcmeta`));
    const users = uses
      .filter((use) => use.list === 'terrain' && use.java === java)
      .map((use) => use.element);
    if (animation === undefined) {
      for (const element of moving.get(java) ?? []) {
        note(
          element,
          `its picture ${java}`,
          'no-component',
          'Its picture has no animation to play.',
        );
      }
      continue;
    }
    const answer = flipbookOf(
      animation,
      path,
      name,
      pngSize(assets.get(java) ?? new Uint8Array()),
      facts,
    );
    for (const element of users) {
      if (answer.leftOut !== undefined) {
        note(element, `the animation of its picture ${java}`, 'no-component', answer.leftOut);
      }
      for (const change of answer.changes) {
        note(element, `${change.part} of its picture ${java}`, 'no-component', change.words);
      }
    }
    if (answer.entry !== undefined) flipbooks.push(answer.entry);
  }

  const listFile = (list: List, path: string): void => {
    const data: { [key: string]: Json } = {};
    for (const [name, picture] of lists[list]) data[name] = { textures: [picture.path] };
    if (Object.keys(data).length === 0) return;
    const json: Json = {
      [fields.packName]: input.projectName,
      [fields.atlas]: facts.textures.atlases[list],
      [fields.data]: data,
    };
    files.push({
      pack: 'resources',
      path,
      ...(build ? { bytes: jsonBytes(json) } : {}),
      from: { msm: 'list' },
    });
  };
  listFile('terrain', folders.terrainTextureList);
  listFile('item', folders.itemTextureList);
  if (flipbooks.length > 0) {
    files.push({
      pack: 'resources',
      path: folders.flipbookList,
      ...(build ? { bytes: jsonBytes(flipbooks) } : {}),
      from: { msm: 'list' },
    });
  }
  files.sort((a, b) => comparePaths(a.path, b.path));
  leftOut.sort(
    (a, b) =>
      compare(keyOf(a.element), keyOf(b.element)) ||
      compare(a.part ?? '', b.part ?? '') ||
      compare(a.words, b.words),
  );
  return { files, leftOut };
}
