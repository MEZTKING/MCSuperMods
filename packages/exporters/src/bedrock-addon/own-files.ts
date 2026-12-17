/**
 * Bedrock files of your own (ADR 0160 D4 as found, B1433): the checks a project's own pack file
 * (`msm:bedrock_file`, `{ pack, path, text }`) passes before the assembler writes it as written,
 * and the binary files kept by ADR 0151's route (`kept/bedrock/<pack>/<path>`, a structure).
 *
 * A file of your own sits in a folder its pack takes with an ending that folder takes (the facts'
 * `behaviourFiles` for the behaviour pack, `paths.resources` for the resource pack), with names
 * of letters, digits, `_`, `-` and `.`, never at a path the add-on writes itself, never under a
 * folder not taken yet (`scripts`, until Bedrock's Script API has its own brief), within a size
 * cap; a `.json` file is JSON Bedrock reads (comments allowed) and every identifier it declares
 * keeps the facts' rule outside the reserved namespaces. A file at one of the shared lists' paths
 * (`textures/terrain_texture.json` and the like, and `functions/tick.json`, FX11) is merged with
 * the list the assembler writes (`lists.ts`). Each refusal is said with the field it comes from
 * (`at`).
 *
 * Owner: B1433; `tick.json` as a shared list FX11.
 */

import type {
  BedrockAddonFacts,
  BedrockBehaviourFolder,
  BedrockLeftOut,
  BedrockPack,
  Json,
} from '@msm/plugin-api';

/** The kind of a Bedrock file of your own. @experimental */
export const BEDROCK_FILE_KIND = 'msm:bedrock_file';

/** The largest file of your own, in UTF-8 bytes (4 MB). @experimental */
export const OWN_FILE_MAX_BYTES = 4 * 1024 * 1024;

/** A line the assembler adds to the element, without the element. */
export type OwnLine = Omit<BedrockLeftOut, 'element'>;

/** What the check of one file of your own answers. @experimental */
export type OwnFileCheck = { ok: true; list: boolean } | { ok: false; line: OwnLine };

/**
 * JSON as Bedrock reads it: `//` and `/* *\/` comments outside strings are allowed. `undefined`
 * when the text is not JSON. @experimental
 */
export function parseBedrockJson(source: string): Json | undefined {
  let out = '';
  let inString = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i] as string;
    if (inString) {
      out += char;
      if (char === '\\') {
        out += source[i + 1] ?? '';
        i++;
      } else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
      continue;
    } else if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) return undefined;
      i = end + 1;
      out += ' ';
      continue;
    }
    out += char;
  }
  try {
    return JSON.parse(out) as Json;
  } catch {
    return undefined;
  }
}

/** A place in a pack: plain relative parts of letters, digits, `_`, `-` and `.`. @experimental */
export function plainPackPath(path: string): boolean {
  return (
    path !== '' &&
    path.split('/').every((part) => /^[A-Za-z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')
  );
}

/** The resource pack's shared lists, which a file of your own merges with. @experimental */
export function sharedListPaths(facts: BedrockAddonFacts): readonly string[] {
  const r = facts.paths.resources;
  return [
    r.terrainTextureList,
    r.itemTextureList,
    r.flipbookList,
    r.soundDefinitions,
    r.soundsList,
  ];
}

/**
 * Whether a file of your own at this place is one of the add-on's shared lists, merged with the
 * list the add-on writes rather than taking its place: the resource pack's picture and sound
 * lists, and the behaviour pack's `tick.json`, whose functions run beside the add-on's (FX11).
 * @experimental
 */
export function isSharedList(facts: BedrockAddonFacts, pack: BedrockPack, path: string): boolean {
  return pack === 'resources'
    ? sharedListPaths(facts).includes(path)
    : path === facts.paths.behaviour.tickList;
}

/** Whether `path` is `entry` or, for an entry ending in `/`, under it. */
function under(path: string, entry: string): boolean {
  return entry.endsWith('/') ? path.startsWith(entry) : path === entry;
}

/** The paths the add-on writes itself in a pack, as `written` names them. */
function written(facts: BedrockAddonFacts, pack: BedrockPack): readonly string[] {
  const paths = facts.paths;
  const own = [paths.manifest, paths.icon, `${paths.texts}/`];
  if (pack === 'resources') return [...own, paths.resources.blocksList];
  return facts.behaviourFiles?.written ?? [...own, paths.behaviour.tickList];
}

/** The behaviour pack's folders: the facts' list, or the folders the add-on writes. */
function behaviourFolders(facts: BedrockAddonFacts): readonly BedrockBehaviourFolder[] {
  if (facts.behaviourFiles !== undefined) return facts.behaviourFiles.folders;
  const b = facts.paths.behaviour;
  const ext = facts.paths.extensions;
  const json = (path: string): BedrockBehaviourFolder => ({
    path,
    endings: ['.json'],
    fromElements: true,
  });
  return [
    json(b.blocks),
    json(b.entities),
    { path: b.functions, endings: [ext.function], fromElements: true },
    json(b.items),
    json(b.lootTables),
    json(b.recipes),
    json(b.spawnRules),
    { path: b.structures, endings: [ext.structure], fromElements: true },
  ];
}

/** The resource pack's folders a file of your own may sit in, with the ending each takes. */
function resourceFolders(facts: BedrockAddonFacts): readonly BedrockBehaviourFolder[] {
  const r = facts.paths.resources;
  const one = (path: string, ending: string): BedrockBehaviourFolder => ({
    path,
    endings: [ending],
    fromElements: true,
  });
  return [
    one(r.animationControllers, '.json'),
    one(r.animations, '.json'),
    one(r.clientEntities, facts.paths.extensions.clientEntity),
    one(r.blockModels, '.json'),
    one(r.entityModels, '.json'),
  ];
}

/** The binary endings: the facts' list, or the structure's ending. */
function binaryEndings(facts: BedrockAddonFacts): readonly string[] {
  return facts.behaviourFiles?.binary ?? [facts.paths.extensions.structure];
}

/** Where a path sits: the folder it is in (the longest that matches) and whether it takes it. */
function folderRule(
  facts: BedrockAddonFacts,
  pack: BedrockPack,
  path: string,
): { taken: boolean; binary: boolean } | undefined {
  const folders = pack === 'behaviour' ? behaviourFolders(facts) : resourceFolders(facts);
  let found: BedrockBehaviourFolder | undefined;
  for (const folder of folders) {
    if (!path.startsWith(`${folder.path}/`)) continue;
    if (found === undefined || folder.path.length > found.path.length) found = folder;
  }
  if (found === undefined) return undefined;
  const inside = path.slice(found.path.length + 1);
  const binary = binaryEndings(facts).some((ending) => path.endsWith(ending));
  if (found.files?.includes(inside) === true) return { taken: true, binary };
  if (found.flat === true && inside.includes('/')) return { taken: false, binary };
  return { taken: found.endings.some((ending) => inside.endsWith(ending)), binary };
}

/** Whether `path` is under a folder a file of your own may not use yet. */
function refusedFolder(facts: BedrockAddonFacts, pack: BedrockPack, path: string): boolean {
  if (pack !== 'behaviour') return false;
  const refused = facts.behaviourFiles?.refused ?? [
    facts.reading?.behaviourFolders.scripts ?? 'scripts',
  ];
  return refused.some((folder) => path === folder || path.startsWith(`${folder}/`));
}

/** RFC 6901 escaping of one reference token. */
export function pointerToken(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** The first identifier a document declares that Bedrock does not take, with its reason. */
function badIdentifier(json: Json, facts: BedrockAddonFacts): OwnLine | undefined {
  if (json === null || typeof json !== 'object' || Array.isArray(json)) return undefined;
  const rules = facts.identifiers;
  const pattern = new RegExp(rules.pattern);
  for (const [key, value] of Object.entries(json)) {
    if (!key.startsWith('minecraft:')) continue;
    const id = (value as { description?: { identifier?: unknown } } | null)?.description
      ?.identifier;
    if (typeof id !== 'string') continue;
    const colon = id.indexOf(':');
    const namespace = colon < 0 ? '' : id.slice(0, colon);
    const name = colon < 0 ? id : id.slice(colon + 1);
    if (rules.reserved.includes(namespace)) {
      return {
        reason: 'minecraft-content',
        words: `It names ${id}, which is Minecraft's own; an add-on does not change it.`,
        at: '/text',
      };
    }
    const fits =
      colon > 0 &&
      pattern.test(namespace) &&
      pattern.test(name) &&
      (rules.maxLength === null || id.length <= rules.maxLength);
    if (!fits) {
      return {
        reason: 'identifier-changed',
        words: `It names ${id}, and Bedrock takes a name only as namespace:name in lower case letters, digits and _.`,
        at: '/text',
      };
    }
  }
  return undefined;
}

/**
 * Checks one Bedrock file of your own against the paired version's facts.
 *
 * @param file - The file as the kind's lowering gives it: its pack, path and text.
 * @param facts - The add-on facts.
 * @returns Whether it goes (and whether it is a shared list, merged), or the line that leaves it
 *   out, with the field it comes from.
 * @experimental
 */
export function checkOwnFile(
  file: { pack: BedrockPack; path: string; text: string },
  facts: BedrockAddonFacts,
): OwnFileCheck {
  const { pack, path, text } = file;
  const refuse = (line: OwnLine): OwnFileCheck => ({ ok: false, line });
  if (!plainPackPath(path)) {
    return refuse({
      reason: 'not-checked',
      words:
        'Its place in the pack may hold only letters, digits, _, - and ., in parts separated by /.',
      at: '/path',
    });
  }
  const list = isSharedList(facts, pack, path);
  if (!list && written(facts, pack).some((entry) => under(path, entry))) {
    return refuse({
      reason: 'identifier-clash',
      words: 'MCSuperMods writes this file itself, so a file of your own cannot take its place.',
      at: '/path',
    });
  }
  if (refusedFolder(facts, pack, path)) {
    return refuse({
      reason: 'not-yet',
      words: 'MCSuperMods does not put files of this folder into an add-on yet.',
      at: '/path',
    });
  }
  if (!list) {
    const rule = folderRule(facts, pack, path);
    const packWords = pack === 'behaviour' ? 'behaviour pack' : 'resource pack';
    if (rule === undefined) {
      return refuse({
        reason: 'not-checked',
        words: `The ${packWords} takes no file in this folder.`,
        at: '/path',
      });
    }
    if (rule.binary) {
      return refuse({
        reason: 'not-checked',
        words: 'A file of this kind is not text, so it goes in only as a kept file.',
        at: '/path',
      });
    }
    if (!rule.taken) {
      return refuse({
        reason: 'not-checked',
        words: 'Its folder takes no file with this name or ending.',
        at: '/path',
      });
    }
  }
  if (new TextEncoder().encode(text).byteLength > OWN_FILE_MAX_BYTES) {
    return refuse({
      reason: 'too-large',
      words: `It is larger than MCSuperMods puts into an add-on (${OWN_FILE_MAX_BYTES / (1024 * 1024)} MB).`,
      at: '/text',
    });
  }
  if (path.endsWith('.json')) {
    const json = parseBedrockJson(text);
    if (json === undefined) {
      return refuse({
        reason: 'not-checked',
        words: 'Its text is not JSON Bedrock can read.',
        at: '/text',
      });
    }
    const bad = badIdentifier(json, facts);
    if (bad !== undefined) return refuse(bad);
  }
  return { ok: true, list };
}

/** A binary file kept by ADR 0151's route, found among the assets. @experimental */
export interface KeptBedrockFile {
  pack: BedrockPack;
  path: string;
  /** The project asset it comes from (`assets/<ns>/kept/bedrock/<pack>/<path>`). */
  asset: string;
  bytes: Uint8Array;
}

/** The kept route's place of a Bedrock file in a project asset path. */
const KEPT = /^assets\/[^/]+\/kept\/bedrock\/(behaviour|resources)\/(.+)$/;

/**
 * The binary Bedrock files kept as project assets (`kept/bedrock/<pack>/<path>` in any
 * namespace), each written byte for byte when its place passes the same checks as a file of
 * your own and its ending is a binary one (a structure); the others named in words.
 *
 * @param assets - The assets the host gave, by project path.
 * @param facts - The add-on facts.
 * @experimental
 */
export function keptBedrockFiles(
  assets: readonly { path: string; bytes: Uint8Array }[],
  facts: BedrockAddonFacts,
): { files: KeptBedrockFile[]; notes: string[] } {
  const files: KeptBedrockFile[] = [];
  const notes: string[] = [];
  for (const asset of assets) {
    const match = KEPT.exec(asset.path);
    if (match === null) continue;
    const pack = match[1] as BedrockPack;
    const path = match[2] as string;
    const rule = plainPackPath(path) ? folderRule(facts, pack, path) : undefined;
    const ok =
      rule?.taken === true &&
      rule.binary &&
      !written(facts, pack).some((entry) => under(path, entry)) &&
      !refusedFolder(facts, pack, path);
    if (ok) files.push({ pack, path, asset: asset.path, bytes: asset.bytes });
    else notes.push(`The kept file ${path} does not go: only a structure goes in as a kept file.`);
  }
  return { files, notes };
}
