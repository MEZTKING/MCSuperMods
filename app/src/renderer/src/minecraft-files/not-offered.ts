/**
 * The files of Minecraft that **Change something in Minecraft** does not offer, each with its
 * reason in plain words (ADR 0150 D1). Every other file of the user's game is placed by
 * `catalogue.ts` under a kind or an asset role; a test holds every path of each target's vendored
 * `files.json` to one or the other, so a folder a newer Minecraft adds is noticed. Pure.
 *
 * @packageDocumentation
 */

/** One rule: a path matches when it starts with `prefix` (if given) and ends with `suffix`. */
export interface NotOffered {
  /** A stable id, for tests and the guide's list. */
  readonly id: string;
  /** The start of the pack path (`assets/minecraft/...`, `data/minecraft/...`). */
  readonly prefix: string;
  /** The end of the path, when the rule is about a kind of file (`.ogg`). */
  readonly suffix?: string;
  /** Why it is not offered, in plain words. */
  readonly reason: string;
}

/** The rules, checked in order. */
export const NOT_OFFERED: readonly NotOffered[] = Object.freeze([
  {
    id: 'sound-files',
    prefix: 'assets/minecraft/',
    suffix: '.ogg',
    reason:
      "Minecraft's sound files are played where they are and never copied: change the sound instead, and give it sounds of your own.",
  },
  {
    id: 'built-in-resource-packs',
    prefix: 'assets/minecraft/resourcepacks/',
    reason: "Minecraft's own extra resource packs, which players turn on in the game.",
  },
  {
    id: 'letter-archives',
    prefix: 'assets/minecraft/font/',
    suffix: '.zip',
    reason:
      "Minecraft's archives of letters for every language: add letters with a font of your own instead.",
  },
  {
    id: 'gpu-warnlist',
    prefix: 'assets/minecraft/gpu_warnlist.json',
    reason: 'The list of graphics cards the game warns about: not something a pack changes.',
  },
  {
    id: 'regional-compliancies',
    prefix: 'assets/minecraft/regional_compliancies.json',
    reason: 'The play-time notices some countries require: not something a pack changes.',
  },
  {
    id: 'deprecated-languages',
    prefix: 'assets/minecraft/lang/deprecated.json',
    reason: 'The list of words the game no longer uses: not a language.',
  },
  {
    id: 'built-in-data-packs',
    prefix: 'data/minecraft/datapacks/',
    reason: "Minecraft's own experiment packs, which players turn on when they make a world.",
  },
  {
    // Newer targets keep each block's own sounds in data files; MSM writes them for a block of the
    // project's own (ADR 0105 D1) and has no kind for Minecraft's.
    id: 'block-sound-sets',
    prefix: 'data/minecraft/block_sound_set/',
    reason:
      "Which sounds each of Minecraft's blocks makes: change the sounds themselves under Sounds and music.",
  },
  {
    id: 'block-sound-set-tags',
    prefix: 'data/minecraft/tags/block_sound_set/',
    reason:
      "Lists of Minecraft's block sounds: change the sounds themselves under Sounds and music.",
  },
  {
    id: 'window-icons',
    prefix: 'assets/icons/',
    reason: "The game window's icons: not part of what a pack changes.",
  },
  {
    id: 'realms',
    prefix: 'assets/realms/',
    reason: "Realms' own pictures and words: not part of what a pack changes.",
  },
]);

/** The rule `packPath` falls under, or `undefined` when it is offered (or unknown). */
export function notOfferedRule(packPath: string): NotOffered | undefined {
  return NOT_OFFERED.find(
    (rule) =>
      packPath.startsWith(rule.prefix) &&
      (rule.suffix === undefined || packPath.endsWith(rule.suffix)),
  );
}
