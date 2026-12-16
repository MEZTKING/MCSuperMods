/**
 * The board pictures of a mod's signs on a version whose game draws signs with its block entity
 * renderer (an older version, ADR 0158 D2; B1382): the target's `blocks.modelTemplates` lacks the
 * sign templates there, so the sign lowering writes each sign's models as its board's picture
 * alone (`particle`, as that game's own signs), and the game's sign renderer draws the board of
 * the sign's wood type, which MSM's runtime registers under the sign's id. That renderer reads
 * the picture `<ns>:entity/signs/<path>` (`<ns>:entity/signs/hanging/<path>` for a hanging sign)
 * from the game's sign atlas, `minecraft:signs`.
 *
 * Lowering writes one element's files and cannot share one file among signs, and an atlas
 * definition is one file for all (`assets/minecraft/atlases/signs.json`, merged by the game
 * across packs), so the content jar exporter writes it here: one `minecraft:single` source per
 * sign, from the picture of its first standing model to the sprite the renderer reads. A project
 * that writes that atlas file itself keeps its sources, and the signs' are added after them. On a
 * target with the templates nothing is written. Pure.
 *
 * @packageDocumentation
 */
import { utf8 } from '@msm/core';
import type { Json, JsonObject, OutputFile, Target } from '@msm/plugin-api';
import { comparePaths } from '../zip';

/** The game's sign atlas definition, in the resource layer. */
export const SIGN_ATLAS_FILE = 'assets/minecraft/atlases/signs.json';

/** The sign types, with the template whose absence means the game draws them, and the sprite folder. */
const SIGN_TYPES: Readonly<Record<string, { template: string; folder: string }>> = {
  sign: { template: 'minecraft:block/template_sign_rot_0', folder: 'entity/signs/' },
  hanging_sign: {
    template: 'minecraft:block/template_hanging_sign_rot_0',
    folder: 'entity/signs/hanging/',
  },
};

const BLOCK_DEFINITION = /^msm\/([^/]+)\/block\/(.+)\.json$/;

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A file's contents as JSON, or `undefined` when its bytes are not JSON. */
function jsonOf(file: OutputFile): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

/**
 * The `minecraft:single` sources of the signs among `files` whose board the target's game draws
 * from its sign atlas, in path order; none on a target that lists the sign templates.
 */
export function signBoardSources(
  files: readonly OutputFile[],
  target: Pick<Target, 'blocks'>,
): JsonObject[] {
  const templates = target.blocks?.modelTemplates;
  if (templates === undefined) return [];
  const byPath = new Map(files.map((file) => [`${file.layer}:${file.path}`, file]));
  const sources: JsonObject[] = [];
  for (const file of [...files].sort((a, b) => comparePaths(a.path, b.path))) {
    if (file.layer !== 'msm') continue;
    const match = BLOCK_DEFINITION.exec(file.path);
    if (match === null) continue;
    const definition = jsonOf(file);
    if (!isObject(definition) || typeof definition.type !== 'string') continue;
    const type = SIGN_TYPES[definition.type];
    if (type === undefined || templates.includes(type.template)) continue;
    const [, namespace, path] = match as unknown as [string, string, string];
    const model = byPath.get(`resourcepack:assets/${namespace}/models/block/${path}_rot_0.json`);
    const contents = model === undefined ? undefined : jsonOf(model);
    const textures = isObject(contents) ? contents.textures : undefined;
    const picture = isObject(textures) ? textures.particle : undefined;
    if (typeof picture !== 'string') continue;
    sources.push({
      type: 'minecraft:single',
      resource: picture,
      sprite: `${namespace}:${type.folder}${path}`,
    });
  }
  return sources;
}

/**
 * The files with the sign atlas holding every sign board's source: `files` unchanged when there
 * is none; otherwise the project's own `signs.json` with the sources added after its own, or a new
 * one at the end.
 */
export function withSignBoardAtlas(
  files: readonly OutputFile[],
  target: Pick<Target, 'blocks'>,
): OutputFile[] {
  const sources = signBoardSources(files, target);
  if (sources.length === 0) return [...files];
  const index = files.findIndex(
    (file) => file.layer === 'resourcepack' && file.path === SIGN_ATLAS_FILE,
  );
  if (index < 0) {
    return [...files, { path: SIGN_ATLAS_FILE, contents: { sources }, layer: 'resourcepack' }];
  }
  const own = files[index] as OutputFile;
  const contents = jsonOf(own);
  const before = isObject(contents) && Array.isArray(contents.sources) ? contents.sources : [];
  const merged: OutputFile = {
    ...own,
    contents: { ...(isObject(contents) ? contents : {}), sources: [...before, ...sources] },
  };
  return files.map((file, i) => (i === index ? merged : file));
}
