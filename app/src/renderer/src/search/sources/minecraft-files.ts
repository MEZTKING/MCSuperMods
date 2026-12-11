/**
 * Minecraft's own files in the search (ADR 0150 D12; B1231): one entry for each file the picker
 * **Change something in Minecraft** offers, named as the picker names it ("Stone bricks (recipe)",
 * "Cow moos (sound)", "German (words)"), built from the user's own game when search is first
 * opened and sent to the search worker as a layer of its own. Choosing one opens the picker on
 * that file. No Minecraft word is written in `@msm/search` or here: the names come from the user's
 * listing and language file, and nothing leaves the computer.
 *
 * Only the groups people ask for by a thing's name are in the search (pictures, sounds, words,
 * recipes, drops, advancements, tags, mobs' looks, enchantments, decorations, trades, dimensions
 * and buildings: about 11,700 files on a release). Models, block states, item definitions, fonts,
 * shaders, world generation's parts and the other files are left to the picker: they would double
 * the worker's index for names people do not search by (B1231 measured a long query at 205 ms with
 * them and 136 ms without, over the static layer).
 *
 * @packageDocumentation
 */

import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type { SearchEntry } from '@msm/search';
import type {
  MinecraftFilesListing,
  MinecraftPathAnswer,
  VanillaNames,
} from '../../../../shared/platform';
import type { MinecraftCatalogue, MinecraftEntry } from '../../minecraft-files/catalogue';
import { asAction, asPreview, type SearchActionDescriptor } from './shared';

/** The layer the entries go to. */
export const MINECRAFT_FILES_LAYER = 'minecraft-files';

/** The entry id of one of Minecraft's files (a sound event by its key in `sounds.json`). */
export function minecraftFileEntryId(entry: Pick<MinecraftEntry, 'packPath' | 'key'>): string {
  return `minecraft-file:${entry.packPath}${entry.key === undefined ? '' : `#${entry.key}`}`;
}

/** What one file of each group is, in a word or two, for its title ("Stone bricks (recipe)"). */
const GROUP_NOUNS: Readonly<Record<string, string>> = {
  pictures: 'picture',
  sounds: 'sound',
  words: 'words',
  looks: 'look',
  particles: 'particle',
  fonts: 'font',
  'screen-effects': 'screen effect',
  crafting: 'recipe',
  drops: 'drops',
  advancements: 'advancement',
  tags: 'list',
  mobs: 'mob look',
  enchantments: 'enchantment',
  damage: 'damage',
  decorations: 'decoration',
  trades: 'trade',
  dialogs: 'dialog',
  dimensions: 'dimension',
  worldgen: 'world generation',
  buildings: 'building',
  other: 'file',
};

/** Extra words each group is asked by. */
const GROUP_WORDS: Readonly<Record<string, readonly string[]>> = {
  pictures: ['texture', 'how it looks'],
  sounds: ['sound', 'music', 'noise'],
  words: ['name', 'rename', 'language', 'translation'],
  crafting: ['recipe', 'craft', 'smelt'],
  drops: ['loot', 'drops', 'loot table'],
  tags: ['tag', 'list'],
  buildings: ['structure', 'building'],
};

/** The groups people ask for by a thing's name; the picker alone lists the others. */
const PLAIN_GROUPS: ReadonlySet<string> = new Set([
  'pictures',
  'sounds',
  'words',
  'crafting',
  'drops',
  'advancements',
  'tags',
  'mobs',
  'enchantments',
  'decorations',
  'trades',
  'dimensions',
  'buildings',
]);

/** What choosing one of Minecraft's files does: the picker opened on it. */
export type MinecraftFileAction = Extract<SearchActionDescriptor, { type: 'minecraft-file' }>;

/** The action of an entry: the file by its pack path; a sound event by its name in a search. */
export function minecraftFileAction(entry: MinecraftEntry): MinecraftFileAction {
  return entry.key === undefined
    ? { type: 'minecraft-file', group: entry.group, path: entry.packPath }
    : { type: 'minecraft-file', group: entry.group, query: entry.name };
}

/**
 * The search entries of a catalogue's files in the groups people ask for by name, one per file (a
 * sound event per event).
 */
export function minecraftFileEntries(
  catalogue: Pick<MinecraftCatalogue, 'entries'>,
): SearchEntry[] {
  const out = new Map<string, SearchEntry>();
  for (const entry of catalogue.entries) {
    if (!PLAIN_GROUPS.has(entry.group)) continue;
    const id = minecraftFileEntryId(entry);
    if (out.has(id)) continue;
    const noun = GROUP_NOUNS[entry.group] ?? 'file';
    const action = minecraftFileAction(entry);
    out.set(id, {
      id,
      source: 'vanilla',
      title: `${entry.name} (${noun})`,
      sentence: "One of Minecraft's own files: change it, or start your own from it.",
      words: ['minecraft', 'change', noun, ...(GROUP_WORDS[entry.group] ?? [])],
      ids: [entry.id],
      available: true,
      action: asAction(action),
      preview: asPreview({ type: 'text' }),
    });
  }
  return [...out.values()];
}

/** What {@link minecraftFilesLayer} reads: the user's game through the window's bridge. */
export interface MinecraftFilesReader {
  listFiles(mcVersion: string): Promise<MinecraftFilesListing | null>;
  readFiles(mcVersion: string, paths: readonly string[]): Promise<MinecraftPathAnswer[]>;
  readNames(targetId: string): Promise<VanillaNames | null>;
}

/** The store key of Minecraft's sound events. */
const SOUNDS_KEY = 'minecraft/sounds.json';

/**
 * The entries of the files the user's own game holds for `target`, or `null` when the game
 * cannot be read (no Minecraft folder set up, or the version not played yet). The catalogue's code
 * is loaded here, when search first needs it.
 */
export async function minecraftFilesLayer(
  kinds: readonly ElementKind[],
  target: TargetFacts,
  reader: MinecraftFilesReader,
): Promise<SearchEntry[] | null> {
  const listing = await reader.listFiles(target.mcVersion);
  if (listing === null) return null;
  const catalogue = await import('../../minecraft-files/catalogue');
  const hasSounds = listing.store.some((entry) => entry.key === SOUNDS_KEY);
  const [places, names, sounds] = await Promise.all([
    catalogue.minecraftPlaces(kinds, target),
    reader.readNames(target.id).catch(() => null),
    hasSounds
      ? reader.readFiles(target.mcVersion, [SOUNDS_KEY]).catch(() => [])
      : Promise.resolve([]),
  ]);
  const answer = sounds[0];
  let soundEvents: string[] = [];
  if (answer?.ok === true) {
    try {
      soundEvents = catalogue.soundEventsOf(JSON.parse(new TextDecoder().decode(answer.bytes)));
    } catch {
      soundEvents = [];
    }
  }
  return minecraftFileEntries(
    catalogue.minecraftCatalogue({ listing, places, names, soundEvents }),
  );
}

type Bridge = {
  minecraft?: Partial<MinecraftFilesReader>;
};

/** The window's bridge as a reader, or `null` on a bridge without the reader (tests, the web). */
export function bridgeMinecraftFiles(): MinecraftFilesReader | null {
  const minecraft = (globalThis as { msm?: Bridge }).msm?.minecraft;
  const { listFiles, readFiles, readNames } = minecraft ?? {};
  if (listFiles === undefined || readFiles === undefined) return null;
  return {
    listFiles: (version) => listFiles.call(minecraft, version),
    readFiles: (version, paths) => readFiles.call(minecraft, version, paths),
    readNames: async (targetId) => (await readNames?.call(minecraft, targetId)) ?? null,
  };
}
