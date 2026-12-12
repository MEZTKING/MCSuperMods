/**
 * What each file of a Bedrock pack is, by the folder and file names the add-on writes with (the
 * facts' `paths`, `sounds.fileForms` and `reading`, ADR 0155 D16): its manifest and icon, its
 * language files and their list, its block, item and mob pictures, its picture lists, its sound
 * files and lists, a behaviour pack's parts and everything else of Bedrock's own, named by its
 * folder. No folder name is written here. Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts, BedrockPathFacts } from '@msm/plugin-api';

/** A picture folder of the resource pack. */
export type BedrockPictureFolder = 'blockTextures' | 'itemTextures' | 'entityTextures';

/** A part of a behaviour pack, by its folder. */
export type BedrockBehaviourPart = keyof BedrockPathFacts['behaviour'] | 'scripts';

/** What one file of a pack is. */
export type BedrockPackFile =
  | { role: 'manifest' }
  | { role: 'icon' }
  | { role: 'languages-list' }
  /** `texts/<code>.lang`. */
  | { role: 'language'; code: string }
  /** A block, item or mob picture; `name` is its path below the folder without its ending. */
  | {
      role: 'picture';
      folder: BedrockPictureFolder;
      name: string;
      /** Its path in the pack without its ending, as Bedrock's lists name it. */
      bedrockName: string;
      form: string;
    }
  /** Another picture of the pack (its screens, particles, sky), Bedrock's own. */
  | { role: 'other-picture'; bedrockName: string; form: string }
  | { role: 'texture-list'; list: 'terrain' | 'item' }
  | { role: 'flipbook-list' }
  | { role: 'sound-definitions' }
  | { role: 'sounds-list' }
  | { role: 'blocks-list' }
  /** A sound file; `name` is its path below the sounds folder without its ending. */
  | { role: 'sound'; name: string; bedrockName: string; form: string }
  /** A file of a behaviour pack's part (its blocks, items, mobs, scripts, …). */
  | { role: 'behaviour'; part: BedrockBehaviourPart }
  /** Any other file, with its first folder (`''` for a file at the root). */
  | { role: 'other'; folder: string };

/** The ending of a file name with its dot, lower case, or `''`. */
export function fileEnding(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
}

function below(path: string, folder: string): string | null {
  return path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : null;
}

/**
 * What one file is, its path relative to the pack's own folder.
 *
 * @param behaviour Whether the pack is a behaviour pack (its folders are read as its parts).
 */
export function bedrockPackFile(
  path: string,
  facts: BedrockAddonFacts,
  behaviour: boolean,
): BedrockPackFile {
  const paths = facts.paths;
  const reading = facts.reading;
  const ending = fileEnding(path);
  if (path === paths.manifest) return { role: 'manifest' };
  if (path === paths.icon) return { role: 'icon' };
  if (path === paths.languagesList) return { role: 'languages-list' };
  const text = below(path, paths.texts);
  if (text !== null && !text.includes('/') && ending === paths.extensions.lang) {
    return { role: 'language', code: text.slice(0, -ending.length) };
  }
  if (behaviour) {
    for (const [part, folder] of Object.entries(paths.behaviour) as [
      keyof BedrockPathFacts['behaviour'],
      string,
    ][]) {
      if (part === 'tickList') continue; // Inside the functions folder.
      if (path === folder || below(path, folder) !== null) {
        return { role: 'behaviour', part };
      }
    }
    const scripts = reading?.behaviourFolders.scripts;
    if (scripts !== undefined && below(path, scripts) !== null) {
      return { role: 'behaviour', part: 'scripts' };
    }
    return { role: 'other', folder: firstFolder(path) };
  }
  const r = paths.resources;
  if (path === r.terrainTextureList) return { role: 'texture-list', list: 'terrain' };
  if (path === r.itemTextureList) return { role: 'texture-list', list: 'item' };
  if (path === r.flipbookList) return { role: 'flipbook-list' };
  if (path === r.soundDefinitions) return { role: 'sound-definitions' };
  if (path === r.soundsList) return { role: 'sounds-list' };
  if (path === r.blocksList) return { role: 'blocks-list' };
  const pictureForms = reading?.pictureForms ?? [];
  if (pictureForms.includes(ending)) {
    const bedrockName = path.slice(0, -ending.length);
    for (const folder of ['blockTextures', 'itemTextures', 'entityTextures'] as const) {
      const rest = below(path, r[folder]);
      if (rest !== null) {
        return {
          role: 'picture',
          folder,
          name: rest.slice(0, -ending.length),
          bedrockName,
          form: ending,
        };
      }
    }
    if (firstFolder(path) === firstFolder(`${r.blockTextures}/x`)) {
      return { role: 'other-picture', bedrockName, form: ending };
    }
  }
  const sound = below(path, r.sounds);
  if (sound !== null && facts.sounds.fileForms.includes(ending)) {
    return {
      role: 'sound',
      name: sound.slice(0, -ending.length),
      bedrockName: path.slice(0, -ending.length),
      form: ending,
    };
  }
  return { role: 'other', folder: firstFolder(path) };
}

/** A path's first folder, or `''` for a file at the root. */
export function firstFolder(path: string): string {
  const slash = path.indexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}
