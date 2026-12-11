/**
 * The words and the pure workings of **Export for Bedrock…** (ADR 0155 D1, D9, D12; B1312): the
 * card **What Bedrock gets** from main's plan (counts by part, the version), the **Left out**
 * list (each element or part with its sentence), the layouts, the version set under More options
 * and what the dialog says after an export. No React here, so the tests read it directly.
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonOutput,
  BedrockAddonPlan,
  BedrockAddonPlanElement,
  BedrockAddonRecord,
  BedrockElementRef,
} from '@msm/exporters/bedrock-addon';
import type { Json } from '@msm/plugin-api';

/** Every sentence of the dialog. */
export const BEDROCK_WORDS = {
  title: 'Export for Bedrock',
  intro:
    'Makes an add-on of your mod for Minecraft Bedrock Edition, which runs on phones, tablets, ' +
    'consoles and Windows. What only Java has is left out, each with why.',
  card: 'What Bedrock gets',
  checking: 'Working out what goes to Bedrock…',
  failed: 'MCSuperMods could not work out what goes to Bedrock.',
  nothing: 'Nothing of this mod goes to Bedrock.',
  versionHelp:
    'Each export raises the version by one, so Bedrock takes the new add-on in place of the old.',
  leftOutHeading: 'Left out',
  noneLeftOut: 'Nothing is left out.',
  show: 'Show',
  limits:
    'Bedrock does not run MCSuperMods’ own mod, so rules, scripts, key binds, the HUD, screens ' +
    'and vehicles stay on Java.',
  saveAsHeading: 'Save as',
  layoutHeading: 'How to save it',
  versionHeading: 'Version',
  versionNotHigher: (last: string) =>
    `Bedrock takes an add-on only when its version is higher than the one it has; the last export was ${last}.`,
  versionUnset: 'Each part of the version is a whole number, such as 1.0.3.',
  newUuids: 'New UUIDs',
  newUuidsHelp:
    'Bedrock knows an add-on by its UUIDs. New ones make this a different add-on from the ones ' +
    'exported before, so both can be in Bedrock at once.',
  newUuidsOn: 'This export makes a new add-on with new UUIDs.',
  uuidsHeading: 'UUIDs',
  export: 'Export…',
  exporting: 'Exporting…',
  exported: 'Exported for Bedrock.',
  reportBeside: 'MSM Bedrock report.txt beside it says what went and what was left out.',
  report: 'The report',
  showInFolder: 'Show in folder',
  openInMinecraft: 'Open in Minecraft',
  openInMinecraftHelp: 'Minecraft opens the add-on and takes both packs.',
  exportAgain: 'Export again',
  close: 'Close',
  cancel: 'Cancel',
  /** The undo step that keeps the add-on's version and UUIDs in the mod (ADR 0155 D9). */
  recordLabel: 'Note the Bedrock export',
} as const;

/** The three layouts (ADR 0155 D1, A7), in the order More options lists them. */
export const LAYOUTS: readonly {
  readonly output: BedrockAddonOutput;
  readonly label: string;
  /** Beside the label under More options. */
  readonly help: string;
  /** Under **Save as**. */
  readonly sentence: string;
}[] = [
  {
    output: 'mcaddon',
    label: 'One .mcaddon file',
    help: 'Bedrock opens it and imports both packs.',
    sentence: 'One .mcaddon file, which Bedrock opens and imports with both packs.',
  },
  {
    output: 'mcpacks',
    label: 'Two .mcpack files',
    help: 'A behaviour pack and a resource pack, opened one at a time.',
    sentence: 'Two .mcpack files, a behaviour pack and a resource pack, opened one at a time.',
  },
  {
    output: 'folders',
    label: 'Two folders',
    help: 'To copy into Bedrock’s pack folders yourself.',
    sentence: 'Two pack folders, to copy into Bedrock’s pack folders yourself.',
  },
];

/** The sentence of a layout. */
export function layoutSentence(output: BedrockAddonOutput): string {
  return LAYOUTS.find((layout) => layout.output === output)?.sentence ?? '';
}

/** One count on the card. */
export interface BedrockCount {
  readonly part: string;
  readonly count: number;
  readonly words: string;
}

/** The parts the card counts (ADR 0155 D1), with their words for one and for more. */
const COUNTED: readonly (readonly [string, string, string])[] = [
  ['blocks', 'block', 'blocks'],
  ['items', 'item', 'items'],
  ['recipes', 'recipe', 'recipes'],
  ['loot', 'loot table', 'loot tables'],
  ['pictures', 'picture', 'pictures'],
  ['sounds', 'sound', 'sounds'],
  ['words', 'language of words', 'languages of words'],
  ['mobs', 'mob', 'mobs'],
  ['functions', 'function', 'functions'],
  ['structures', 'structure', 'structures'],
  ['other', 'other thing', 'other things'],
];

/** `count` with its word, one or more. */
export function countWords(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The card's counts, the parts that hold something only: the elements that go (whole or with
 * changes) by part, the pictures, sound events and languages the add-on holds.
 */
export function cardCounts(plan: BedrockAddonPlan): BedrockCount[] {
  const counts = plan.counts as Readonly<Record<string, number | undefined>>;
  const shared: Readonly<Record<string, number>> = {
    pictures: plan.shared.pictures,
    sounds: plan.shared.sounds,
    words: plan.shared.languages,
  };
  const out: BedrockCount[] = [];
  for (const [part, one, many] of COUNTED) {
    const count = shared[part] ?? counts[part] ?? 0;
    if (count > 0) out.push({ part, count, words: countWords(count, one, many) });
  }
  return out;
}

/** The version as players read it, `1.0.3`; empty without a record. */
export function versionText(record: BedrockAddonRecord | undefined): string {
  return record === undefined ? '' : record.version.join('.');
}

/** The card's version line. */
export function versionLine(plan: BedrockAddonPlan): string {
  const version = versionText(plan.record);
  return version === ''
    ? `For Bedrock ${plan.bedrockVersion} or newer.`
    : `Add-on version ${version}, for Bedrock ${plan.bedrockVersion} or newer.`;
}

/** The card's summary line: how many go, go with changes and are left out. */
export function summaryLine(plan: BedrockAddonPlan): string {
  const leftOut = plan.elements.filter((element) => element.status === 'left-out').length;
  const goes = plan.goes.length;
  return (
    (goes === 1
      ? '1 thing goes to Bedrock as it is, '
      : `${goes} things go to Bedrock as they are, `) +
    `${countWords(plan.goesWithChanges.length, 'goes', 'go')} with changes and ` +
    `${countWords(leftOut, 'is', 'are')} left out.`
  );
}

/** One line of the **Left out** list. */
export interface LeftOutRow {
  /** Tells rows apart. */
  readonly key: string;
  readonly element: BedrockElementRef;
  /** The element's name in words. */
  readonly name: string;
  /** The part left out or changed, in words; absent when the whole element is left out. */
  readonly part?: string;
  /** The sentence why. */
  readonly words: string;
}

/** The sentence of an element left out with no line of its own (as the report says it). */
const LEFT_OUT_DEFAULT = 'It does not go to Bedrock.';

const keyOf = (element: BedrockElementRef): string => `${element.kind}|${element.id}`;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The **Left out** list: the elements left out whole first, then the parts of those that go with
 * changes, each sorted by name, then part. Elements that go with nothing of their own
 * (`carried`) list none.
 */
export function leftOutRows(plan: BedrockAddonPlan): LeftOutRow[] {
  const elements = new Map<string, BedrockAddonPlanElement>();
  for (const element of plan.elements) elements.set(keyOf(element), element);
  const whole: LeftOutRow[] = [];
  const parts: LeftOutRow[] = [];
  const named = new Set<string>();
  plan.leftOut.forEach((line, index) => {
    const key = keyOf(line.element);
    const element = elements.get(key);
    const name = element?.name ?? line.element.id;
    const leftOut = element?.status === 'left-out';
    if (line.part === undefined && leftOut) named.add(key);
    const row: LeftOutRow = {
      key: `${key}|${index}`,
      element: { id: line.element.id, kind: line.element.kind },
      name,
      ...(line.part === undefined ? {} : { part: line.part }),
      words: line.words,
    };
    (line.part === undefined && leftOut ? whole : parts).push(row);
  });
  for (const element of plan.elements) {
    const key = keyOf(element);
    if (element.status !== 'left-out' || named.has(key)) continue;
    whole.push({
      key: `${key}|default`,
      element: { id: element.id, kind: element.kind },
      name: element.name,
      words: LEFT_OUT_DEFAULT,
    });
  }
  const order = (a: LeftOutRow, b: LeftOutRow): number =>
    compare(a.name, b.name) || compare(a.part ?? '', b.part ?? '') || compare(a.words, b.words);
  return [...whole.sort(order), ...parts.sort(order)];
}

/**
 * The version typed under More options, as three whole numbers; `undefined` when a part is not
 * one.
 */
export function parseVersion(
  parts: readonly string[],
): readonly [number, number, number] | undefined {
  if (parts.length !== 3) return undefined;
  const numbers = parts.map((part) => (/^\d{1,9}$/.test(part.trim()) ? Number(part) : Number.NaN));
  if (numbers.some((number) => !Number.isSafeInteger(number))) return undefined;
  return [numbers[0] as number, numbers[1] as number, numbers[2] as number];
}

/** Whether version `a` is higher than `b`. */
export function versionHigher(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): boolean {
  for (let index = 0; index < 3; index++) {
    const left = a[index] as number;
    const right = b[index] as number;
    if (left !== right) return left > right;
  }
  return false;
}

/** The version of the record a mod keeps, or `undefined` before its first export. */
export function keptVersion(
  record: Json | undefined,
): readonly [number, number, number] | undefined {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) return undefined;
  const version = record.version;
  if (!Array.isArray(version) || version.length !== 3) return undefined;
  if (!version.every((part) => typeof part === 'number' && Number.isSafeInteger(part))) {
    return undefined;
  }
  return [version[0] as number, version[1] as number, version[2] as number];
}

/** A file's size in words: bytes, KB or MB. */
export function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
