/**
 * The names **Change something in Minecraft** gives Minecraft's files (ADR 0150 D1): from the
 * user's own language file (`VanillaNames`, read through `readLangNames`) where the file names a
 * block, item, mob, biome, enchantment or effect, else from the file name in words, as the
 * texture picker names textures. Languages are named by their code, sound events by their
 * subtitle. Pure: kept in memory, never written anywhere.
 *
 * @packageDocumentation
 */

import type { VanillaNameSort, VanillaNames } from '../../../shared/platform';
import { textureName } from '../components/mc-textures/catalogue';
import { nameOf } from '../search/vanilla-names';
import { words } from './groups';

/**
 * The sorts of name a kind's files are named by, first match wins: a recipe is mostly named
 * after the item it makes, a block definition after its block.
 */
const KIND_SORTS: Readonly<Record<string, readonly VanillaNameSort[]>> = {
  'minecraft:block_definition': ['blocks'],
  'minecraft:item_definition': ['items', 'blocks'],
  'minecraft:recipe': ['items', 'blocks'],
  'minecraft:worldgen/biome': ['biomes'],
  'minecraft:enchantment': ['enchantments'],
};

/**
 * The sorts a folder within a file's path names (`models/block/stone`, `loot_table/entities/cow`,
 * `textures/mob_effect/speed`): Minecraft's own way of keeping things apart.
 */
const SEGMENT_SORTS: Readonly<Record<string, readonly VanillaNameSort[]>> = {
  block: ['blocks'],
  blocks: ['blocks'],
  item: ['items', 'blocks'],
  items: ['items', 'blocks'],
  entity: ['entityTypes'],
  entities: ['entityTypes'],
  mob_effect: ['effects'],
};

/** The name of `minecraft:<part>` in the first of `sorts` that has one. */
function lookUp(
  names: VanillaNames | null | undefined,
  sorts: readonly VanillaNameSort[],
  part: string,
): string | undefined {
  for (const sort of sorts) {
    const name = nameOf(names, sort, `minecraft:${part}`);
    if (name !== undefined) return name;
  }
  return undefined;
}

/**
 * The name `idPath` gives a thing in the user's language: by the kind's sorts first, then by a
 * folder in the path that says what it names (`blocks/stone`); a file of something named
 * (`entity/cow/brown_mooshroom`) is named with its owner (`Brown mooshroom (Cow)`).
 */
function namedThing(
  idPath: string,
  kindId: string | undefined,
  names: VanillaNames | null | undefined,
): string | undefined {
  if (names === null || names === undefined) return undefined;
  const parts = idPath.split('/');
  const last = parts[parts.length - 1] ?? idPath;
  const byKind = kindId === undefined ? undefined : KIND_SORTS[kindId];
  if (byKind !== undefined) {
    const found = lookUp(names, byKind, last);
    if (found !== undefined) return found;
  }
  for (let index = 0; index < parts.length - 1; index += 1) {
    const sorts = SEGMENT_SORTS[parts[index] ?? ''];
    if (sorts === undefined) continue;
    const found = lookUp(names, sorts, last);
    if (found !== undefined) return found;
    const owner =
      index + 2 < parts.length ? lookUp(names, sorts, parts[index + 1] ?? '') : undefined;
    if (owner !== undefined) return `${words(last)} (${owner})`;
  }
  return undefined;
}

/**
 * The name of a file of a kind, from its id's path (`block/stone`, `blocks/stone`,
 * `stone_bricks`): the thing it names in the user's language when the language file has it,
 * else the file name in words, with its folder when the file name does not say it.
 */
export function fileName(
  idPath: string,
  kindId: string | undefined,
  names: VanillaNames | null | undefined,
): string {
  return namedThing(idPath, kindId, names) ?? textureName(idPath);
}

/**
 * The name of a picture from its path below `textures/` (`block/stone`,
 * `entity/cow/brown_mooshroom`): as {@link fileName}, without the picture folder itself in the
 * name made from the file name.
 */
export function pictureName(
  pathInTextures: string,
  names: VanillaNames | null | undefined,
): string {
  const found = namedThing(pathInTextures, undefined, names);
  if (found !== undefined) return found;
  const slash = pathInTextures.indexOf('/');
  return textureName(slash < 0 ? pathInTextures : pathInTextures.slice(slash + 1));
}

/** The display names of languages, when the runtime has them. */
let displayNames: Intl.DisplayNames | null | undefined;

function languageNames(): Intl.DisplayNames | null {
  if (displayNames === undefined) {
    try {
      displayNames = new Intl.DisplayNames(['en-GB'], { type: 'language', fallback: 'none' });
    } catch {
      displayNames = null;
    }
  }
  return displayNames;
}

/**
 * Minecraft's made-up languages, whose codes the runtime would read as real ones (`en_pt` is not
 * Portuguese English, `lol_us` not Mongo): named by their code. The picker shows the language's
 * own name when the file is read.
 */
const MADE_UP_LANGUAGES: ReadonlySet<string> = new Set([
  'en_pt',
  'en_ud',
  'enp',
  'enws',
  'lol_us',
  'qya_aa',
  'tlh_aa',
]);

/**
 * The name of a language from Minecraft's code (`en_us`: "American English", `de_de`:
 * "German (Germany)"), or the code in capitals when the runtime does not know it or the language
 * is one of Minecraft's made-up ones (`lol_us`).
 */
export function languageName(code: string): string {
  if (MADE_UP_LANGUAGES.has(code)) return code.toUpperCase();
  const [language, region] = code.split('_');
  const tag = region === undefined ? language : `${language}-${region.toUpperCase()}`;
  try {
    const name = tag === undefined ? undefined : languageNames()?.of(tag);
    if (name !== undefined && name !== '' && name.toLowerCase() !== tag?.toLowerCase()) {
      return name;
    }
  } catch {
    // An unknown or malformed code: named by the code below.
  }
  return code.toUpperCase();
}

/**
 * The name of a sound event (`entity.cow.ambient`): its subtitle in the user's language when it
 * has one ("Cow moos"), else its name in words ("Entity cow ambient").
 */
export function soundEventName(event: string, names: VanillaNames | null | undefined): string {
  return nameOf(names, 'subtitles', event) ?? words(event);
}
