/**
 * The review's words for a Bedrock pack (ADR 0151 R4, B1260): what comes in, in groups (pictures
 * matched to Minecraft's, pictures for the mod, sounds, words by language), what is left out with
 * its reason, and a behaviour pack's parts listed. Names in words, never a path or an id: a
 * picture by its short name, a language by its name in English. In a Bedrock project (ADR 0160
 * D4, B1439) the files taken whole are one group, **Bedrock files of your own**, by part, in
 * place of the behaviour pack's list. Pure.
 *
 * @packageDocumentation
 */

import type { BedrockLeftOutReason, BedrockPictureGroup, BedrockPlan } from './places';

/** A group of the review. */
export type BedrockReportGroupId =
  | 'matched'
  | 'own-pictures'
  | 'sounds'
  | 'words'
  | 'left-out'
  | 'behaviour'
  | 'own';

/** One line of a group. */
export interface BedrockReportLine {
  name: string;
  detail: string | null;
}

/** One group of the review, with a sentence under it when it needs one. */
export interface BedrockReportGroup {
  id: BedrockReportGroupId;
  title: string;
  lines: BedrockReportLine[];
  note: string | null;
}

/** The review of a Bedrock pack. */
export interface BedrockReport {
  /** One sentence of what comes in and what does not. */
  summary: string;
  /** The groups that have lines, in order. */
  groups: BedrockReportGroup[];
}

/** The sentence of each reason a file is left out. */
export const BEDROCK_LEFT_OUT_WORDS: Readonly<Record<BedrockLeftOutReason, string>> = {
  'sound-form': 'Java plays Ogg Vorbis only.',
  'no-sound-file': 'None of its sound files is one Java plays.',
  'no-locale': 'Java has no language paired with this one.',
  'own-name': 'These words name Bedrock’s own things, which MSM cannot match to Java’s yet.',
  'bedrock-only': 'It is Bedrock’s own, and Java has nothing that reads it.',
  'bad-name': 'Its name has characters Java does not allow.',
  'same-place': 'Another file of the pack goes to the same place.',
  'no-picture': 'It moves a picture the pack does not have.',
  'other-pack': 'It is not a resource pack, so nothing of it comes in.',
  outside: 'It is in none of the add-on’s packs.',
  refused: 'MSM could not open this pack.',
  'own-file': 'The add-on does not take this file.',
  'not-text': 'It is not text MCSuperMods can give back exactly as it is.',
};

/** The sentence under the pictures when Minecraft is not set up (ADR 0151 R4). */
export const BEDROCK_UNMATCHED_WORDS =
  'Set up Minecraft so MCSuperMods can match these to Java’s pictures.';

/** The sentence under a behaviour pack's parts (ADR 0151 R4, vetoable default R-h). */
export const BEDROCK_BEHAVIOUR_WORDS =
  'A behaviour pack’s blocks, items, mobs, functions and scripts are Bedrock’s own, so they are not brought in. The original stays with your mod.';

const PICTURE_WORDS: Readonly<Record<BedrockPictureGroup, string>> = {
  blocks: 'Block picture',
  items: 'Item picture',
  mobs: 'Mob picture',
};

/** The sentence under a Bedrock project's files of your own (ADR 0160 D4, amending R-h). */
export const BEDROCK_OWN_WORDS =
  'They come in exactly as they are, as Bedrock files of your own, and go back out with your add-on. Added to a Java mod, they are listed and not brought in.';

/** The title of a Bedrock project's files of your own. */
export const BEDROCK_OWN_TITLE = 'Bedrock files of your own';

/** A behaviour pack's parts in words, by the facts' folder keys. */
const PART_WORDS: Readonly<Record<string, string>> = {
  blocks: 'Blocks',
  items: 'Items',
  entities: 'Mobs',
  spawnRules: 'Where mobs spawn',
  recipes: 'Recipes',
  lootTables: 'Loot tables',
  functions: 'Functions',
  structures: 'Structures',
  scripts: 'Scripts',
  other: 'Other files',
  resources: 'Resource pack files',
};

/** A name's last part in words: `textures/blocks/soft_stone` to `soft stone`. */
function words(name: string): string {
  const base = baseName(name);
  return base.replace(/[_-]+/g, ' ').trim() || base;
}

/** A path's last part without its ending. */
function baseName(path: string): string {
  const last = path.slice(path.lastIndexOf('/') + 1);
  const dot = last.lastIndexOf('.');
  return dot > 0 ? last.slice(0, dot) : last;
}

/** A Java locale's or Bedrock code's language in English (`en_us` to `American English`), or the locale. */
export function languageWords(locale: string): string {
  try {
    const tag = locale.replace('_', '-');
    const name = new Intl.DisplayNames(['en-GB'], { type: 'language', fallback: 'none' }).of(tag);
    return name === undefined ? locale : name;
  } catch {
    return locale;
  }
}

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
}

/** A list in words: `a`, `a and b`, `a, b and c`. */
function listWords(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** The review's groups and summary of a plan. */
export function bedrockReport(plan: BedrockPlan): BedrockReport {
  const groups: BedrockReportGroup[] = [];
  const pictureLine = (picture: BedrockPlan['pictures'][number]): BedrockReportLine => ({
    name: words(picture.shortNames[0] ?? picture.bedrockName),
    detail: PICTURE_WORDS[picture.group],
  });
  const matched = plan.pictures.filter((picture) => picture.minecraft);
  const own = plan.pictures.filter((picture) => !picture.minecraft);
  const moving = new Set(plan.animations.map((animation) => animation.assetPath));
  if (matched.length > 0) {
    groups.push({
      id: 'matched',
      title: 'Pictures matched to Minecraft’s',
      lines: matched.map(pictureLine),
      note: 'Each one changes Minecraft’s picture of the same name in your game.',
    });
  }
  if (own.length > 0) {
    groups.push({
      id: 'own-pictures',
      title: 'Pictures for your mod',
      lines: own.map((picture) => ({
        ...pictureLine(picture),
        detail: moving.has(`${picture.assetPath}.mcmeta`)
          ? `${PICTURE_WORDS[picture.group]} that moves`
          : PICTURE_WORDS[picture.group],
      })),
      note: plan.unmatched ? BEDROCK_UNMATCHED_WORDS : null,
    });
  }
  if (plan.soundEvents.length > 0) {
    groups.push({
      id: 'sounds',
      title: 'Sounds',
      lines: plan.soundEvents.map((event) => {
        const sounds = event.definition as { sounds?: unknown[] };
        return {
          name: event.bedrockName,
          detail: count(sounds.sounds?.length ?? 0, 'sound file', 'sound files'),
        };
      }),
      note: null,
    });
  }
  if (plan.words.length > 0) {
    groups.push({
      id: 'words',
      title: 'Words',
      lines: plan.words.map((language) => ({
        name: languageWords(language.locale),
        detail: count(Object.keys(language.lines).length, 'line', 'lines'),
      })),
      note: null,
    });
  }
  const notCarried = [...new Set(plan.animations.flatMap((animation) => animation.notCarried))];
  const leftOut: BedrockReportLine[] = plan.leftOut.map((line) => {
    const sentence =
      (line.reason === 'refused' || line.reason === 'own-file') && line.detail !== undefined
        ? line.detail
        : line.reason === 'own-name' && line.detail !== undefined
          ? `${count(Number(line.detail), 'line', 'lines')}: ${BEDROCK_LEFT_OUT_WORDS['own-name']}`
          : BEDROCK_LEFT_OUT_WORDS[line.reason];
    const name =
      line.reason === 'no-sound-file' && line.detail !== undefined
        ? line.detail
        : line.reason === 'no-locale' || line.reason === 'own-name'
          ? languageWords(baseName(line.from))
          : words(line.from);
    return { name, detail: sentence };
  });
  if (leftOut.length > 0 || notCarried.length > 0) {
    groups.push({
      id: 'left-out',
      title: 'Left out',
      lines: leftOut,
      note:
        notCarried.length > 0
          ? `Java’s animations have nothing for ${listWords(notCarried.map((field) => words(field)))}, so the pictures move without it.`
          : null,
    });
  }
  const bedrockProject = plan.edition === 'bedrock';
  if (bedrockProject && plan.own.length > 0) {
    const parts = new Map<string, number>();
    for (const file of plan.own) parts.set(file.part, (parts.get(file.part) ?? 0) + 1);
    groups.push({
      id: 'own',
      title: BEDROCK_OWN_TITLE,
      lines: [...parts.entries()].map(([part, n]) => ({
        name: PART_WORDS[part] ?? PART_WORDS.other ?? part,
        detail: count(n, 'file', 'files'),
      })),
      note: BEDROCK_OWN_WORDS,
    });
  }
  if (!bedrockProject && plan.behaviour.length > 0) {
    const parts = new Map<string, number>();
    for (const file of plan.behaviour) parts.set(file.part, (parts.get(file.part) ?? 0) + 1);
    groups.push({
      id: 'behaviour',
      title: 'A behaviour pack',
      lines: [...parts.entries()].map(([part, n]) => ({
        name: PART_WORDS[part] ?? PART_WORDS.other ?? part,
        detail: count(n, 'file', 'files'),
      })),
      note: BEDROCK_BEHAVIOUR_WORDS,
    });
  }

  const coming: string[] = [];
  if (plan.pictures.length > 0) coming.push(count(plan.pictures.length, 'picture', 'pictures'));
  if (plan.soundEvents.length > 0) coming.push(count(plan.soundEvents.length, 'sound', 'sounds'));
  if (plan.words.length > 0) {
    coming.push(`words in ${count(plan.words.length, 'language', 'languages')}`);
  }
  if (bedrockProject && plan.own.length > 0) {
    coming.push(count(plan.own.length, 'Bedrock file of your own', 'Bedrock files of your own'));
  }
  const out = plan.leftOut.length + (!bedrockProject && plan.behaviour.length > 0 ? 1 : 0);
  const summary =
    coming.length === 0
      ? bedrockProject
        ? 'Nothing of this pack comes in.'
        : 'Nothing of this pack comes into a Java mod.'
      : `${capital(listWords(coming))} ${coming.length === 1 && coming[0]?.startsWith('1 ') ? 'comes' : 'come'} in${out > 0 ? `; ${count(out, 'thing is', 'things are')} left out` : ''}.`;
  return { summary, groups };
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
