/**
 * The textures of the user's own Minecraft as **Start from a Minecraft texture** and **Change a
 * Minecraft texture** list them (ADR 0129 D4, ADR 0150 D4): every picture below the jar's
 * `assets/minecraft/textures/` and the asset store's pictures (the title screen's), as entries
 * with a name made from the file name, a folder in words, the texture id (shown only under More
 * options) and whether Minecraft keeps a `.png.mcmeta` beside it; the search over them; reading a
 * pick. The paths come from the reader of the user's own game (`minecraft:listFiles`, ADR 0150
 * D2) or, without it, from the local asset cache (ADR 0011); MSM ships none. Loaded with the
 * picker. Pure: no DOM, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import {
  animationMeta,
  MC_STORE_TEXTURES_PREFIX,
  MC_TEXTURES_PREFIX,
  type McTexture,
  type McTextureFolder,
  type McTexturePick,
  pickSidecar,
  pngSize,
  textureName,
  texturePlaceOf,
  words,
} from './catalogue';

/**
 * The folders the picker names, in order, with their words (ADR 0150 D4). A folder of the jar
 * this list does not name is offered after them, its name in words ({@link folderLabel}).
 * `equipment` is the armour layers below `entity/equipment/`; `title` the asset store's title
 * screen pictures.
 */
export const MC_TEXTURE_FOLDERS = [
  { id: 'block', label: 'Blocks' },
  { id: 'item', label: 'Items' },
  { id: 'entity', label: 'Mobs' },
  { id: 'equipment', label: 'Armour' },
  { id: 'particle', label: 'Particles' },
  { id: 'gui', label: 'Screens and icons' },
  { id: 'painting', label: 'Paintings' },
  { id: 'environment', label: 'Sky and weather' },
  { id: 'misc', label: 'Screen effects' },
  { id: 'map', label: 'Maps' },
  { id: 'colormap', label: 'Grass and leaf colours' },
  { id: 'font', label: 'Letters' },
  { id: 'mob_effect', label: 'Effect icons' },
  { id: 'trims', label: 'Armour trims' },
  { id: 'palettes', label: 'Palettes' },
  { id: 'title', label: 'Title screen' },
] as const;

const NAMED_FOLDERS: readonly string[] = MC_TEXTURE_FOLDERS.map((entry) => entry.id);

/** The words of a folder: its label, or its name in words for a folder the list does not name. */
export function folderLabel(folder: McTextureFolder): string {
  return MC_TEXTURE_FOLDERS.find((entry) => entry.id === folder)?.label ?? words(folder);
}

/** The position of a folder: the named ones in their order, then the others by name. */
function folderOrder(folder: string): number {
  const index = NAMED_FOLDERS.indexOf(folder);
  return index < 0 ? NAMED_FOLDERS.length : index;
}

/** Sorts folder ids: the named ones first in their order, then the others by name. */
export function sortFolders(folders: Iterable<string>): McTextureFolder[] {
  return [...new Set(folders)].sort(
    (a, b) => folderOrder(a) - folderOrder(b) || a.localeCompare(b),
  );
}

/**
 * The textures among `paths` (jar paths below {@link MC_TEXTURES_PREFIX}, as
 * `minecraft:listFiles` or `minecraft:listAssets` answer them, and asset store keys below
 * {@link MC_STORE_TEXTURES_PREFIX}): one entry per `.png` in a folder, sorted by folder and then
 * name. A picture both in the jar and in the store is offered once, from the jar.
 */
export function minecraftTextures(paths: readonly string[]): McTexture[] {
  const all = new Set(paths);
  const seen = new Set<string>();
  const out: McTexture[] = [];
  const ordered = [
    ...paths.filter((path) => path.startsWith(MC_TEXTURES_PREFIX)),
    ...paths.filter((path) => path.startsWith(MC_STORE_TEXTURES_PREFIX)),
  ];
  for (const jarPath of ordered) {
    if (!jarPath.endsWith('.png')) continue;
    const source = jarPath.startsWith(MC_TEXTURES_PREFIX) ? 'jar' : 'store';
    const prefix = source === 'jar' ? MC_TEXTURES_PREFIX : MC_STORE_TEXTURES_PREFIX;
    const rest = jarPath.slice(prefix.length, -'.png'.length);
    if (seen.has(rest)) continue;
    const place = texturePlaceOf(rest, source);
    if (place === null || place.inFolder === '') continue;
    seen.add(rest);
    const sidecar = all.has(`${jarPath}.mcmeta`);
    out.push({
      jarPath,
      source,
      assetPath: `textures/${rest}.png`,
      id: `minecraft:${rest}`,
      folder: place.folder,
      name: textureName(place.inFolder),
      sidecar,
      animated: sidecar && place.folder !== 'gui' && place.folder !== 'title',
    });
  }
  return out.sort(
    (a, b) =>
      folderOrder(a.folder) - folderOrder(b.folder) ||
      a.folder.localeCompare(b.folder) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );
}

/** The folders that hold at least one of `textures`, in the picker's order. */
export function foldersOf(textures: readonly McTexture[]): McTextureFolder[] {
  return sortFolders(textures.map((texture) => texture.folder));
}

/**
 * The textures of `folder` (`'all'`: every folder) whose name, or id, holds every word of
 * `query`: a name that is the query comes first, then names that start with it, then the rest in
 * their order.
 */
export function filterTextures(
  textures: readonly McTexture[],
  folder: McTextureFolder | 'all',
  query: string,
): McTexture[] {
  const inFolder = folder === 'all' ? [...textures] : textures.filter((t) => t.folder === folder);
  const wanted = query.trim().toLowerCase();
  if (wanted === '') return inFolder;
  const tokens = wanted.split(/[\s_:/]+/).filter((token) => token !== '');
  const rank = (texture: McTexture): number => {
    const name = texture.name.toLowerCase();
    if (name === wanted) return 0;
    if (name.startsWith(wanted)) return 1;
    return 2;
  };
  return inFolder
    .filter((texture) => {
      const text = `${texture.name} ${texture.id}`.toLowerCase();
      return tokens.every((token) => text.includes(token));
    })
    .map((texture, index) => ({ texture, index, rank: rank(texture) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.texture);
}

/** Reads a picked texture and Minecraft's sidecar beside it. */
export async function readPick(
  host: { read(path: string): Promise<Uint8Array | null> },
  texture: McTexture,
): Promise<McTexturePick> {
  const bytes = await host.read(texture.jarPath);
  if (bytes === null) {
    throw new Error(`${texture.name} is not in your Minecraft's textures any more.`);
  }
  const sidecar = texture.sidecar
    ? await host.read(`${texture.jarPath}.mcmeta`).catch(() => null)
    : null;
  const size = pngSize(bytes);
  const mcmeta =
    sidecar === null
      ? null
      : size === null
        ? animationMeta(sidecar)
        : pickSidecar(sidecar, size.width, size.height);
  return { texture, bytes, mcmeta };
}
