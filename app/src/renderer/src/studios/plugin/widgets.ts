/**
 * The logic of Studio layouts and sections from data (ADR 0137 D2, B850), without React: reading
 * a plugin's layout (its data is checked here, never trusted), checking every path against the
 * kind's schema (a path the schema lacks refuses the layout with that path), and the seven
 * additions of spike B840 S12: shown when ({@link conditionHolds}), choices from somewhere
 * ({@link resolveChoices}), one of several shapes ({@link shapeIndex}), a list, shown differently
 * from stored ({@link shownValue}, {@link storedChange}), an optional part, and text with values
 * ({@link fillText}).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type {
  LayoutChoices,
  LayoutCondition,
  LayoutDisplay,
  LayoutItem,
  LayoutSection,
  LayoutWidget,
  StudioLayout,
  StudioSectionContribution,
} from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import { resolveNode } from '../../forms/schema-utils';

/** The widgets a field may name (spike B840 S12's list; `list` is a part of its own). */
export const LAYOUT_WIDGETS: readonly LayoutWidget[] = Object.freeze([
  'text',
  'number',
  'slider',
  'toggle',
  'choice',
  'colour',
  'thing',
  'texture',
]);

/** The most parts a layout or a section may have, and how deep they may nest. */
export const LAYOUT_LIMITS = Object.freeze({ parts: 500, depth: 12, text: 2_000 });

/** A check's answer: the value, or why it was refused. */
export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

// Pointers --------------------------------------------------------------------------------

const POINTER = /^(?:\/[^/]*)*$/;

/** The segments of a JSON pointer, unescaped. */
export function pointerSegments(pointer: string): string[] {
  if (pointer === '') return [];
  return pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
}

/** A pointer from segments. */
export function pointerOf(segments: readonly (string | number)[]): string {
  return segments
    .map((segment) => `/${String(segment).replaceAll('~', '~0').replaceAll('/', '~1')}`)
    .join('');
}

/** `path` (from a part) under `base` (the part's place). */
export function joinPointer(base: string, path: string): string {
  return `${base}${path}`;
}

/** The value at `pointer` in `root`, or `undefined`. */
export function valueAt(root: Json | undefined, pointer: string): Json | undefined {
  let current: Json | undefined = root;
  for (const segment of pointerSegments(pointer)) {
    if (Array.isArray(current)) {
      if (!/^(0|[1-9][0-9]*)$/.test(segment)) return undefined;
      current = current[Number(segment)];
    } else if (typeof current === 'object' && current !== null) {
      current = Object.hasOwn(current, segment) ? current[segment] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}

/** Whether two JSON values are the same. */
export function sameJson(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, index) => sameJson(entry, b[index]));
  }
  const left = a as Record<string, Json>;
  const right = b as Record<string, Json>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]));
}

// Addition 1: shown when ------------------------------------------------------------------

/** Whether `condition` holds for the part at `root` (paths start there). */
export function conditionHolds(
  condition: LayoutCondition | undefined,
  root: Json | undefined,
): boolean {
  if (condition === undefined) return true;
  if ('all' in condition) return condition.all.every((entry) => conditionHolds(entry, root));
  if ('any' in condition) return condition.any.some((entry) => conditionHolds(entry, root));
  if ('not' in condition) return !conditionHolds(condition.not, root);
  const value = valueAt(root, condition.path);
  if ('equals' in condition) return sameJson(value, condition.equals);
  if ('oneOf' in condition) return condition.oneOf.some((entry) => sameJson(value, entry));
  return (value !== undefined) === condition.present;
}

// Addition 2: choices from somewhere ------------------------------------------------------

/** One choice as a field shows it. */
export interface ShownChoice {
  value: Json;
  label: string;
  help?: string;
}

/** What {@link resolveChoices} reads. */
export interface ChoiceSources {
  /** The target's facts (`TargetFacts`). */
  facts: unknown;
  /** The ids of the project's elements of a kind. */
  elementIds(kind: string): readonly string[];
  /** Plain words for an id that has no label. */
  wordsOf(id: string): string;
  /** The part's data, for `from: 'data'`. */
  root: Json | undefined;
}

/** The value at a dotted path of an object, or `undefined`. */
function dotted(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** Words for a stored value that is not among the choices. */
export function asTheGameWritesIt(value: Json): string {
  return `${typeof value === 'string' ? value : JSON.stringify(value)} (as the game writes it)`;
}

/**
 * The choices of a field, with a stored value that is not among them added first as "as the
 * game writes it" (and kept).
 */
export function resolveChoices(
  choices: LayoutChoices | undefined,
  stored: Json | undefined,
  sources: ChoiceSources,
): ShownChoice[] {
  let out: ShownChoice[] = [];
  const labelled = (values: readonly Json[], labels?: Readonly<Record<string, string>>) =>
    values.map((value) => ({
      value,
      label:
        typeof value === 'string'
          ? (labels?.[value] ?? (value.includes(':') ? sources.wordsOf(value) : value))
          : String(value),
    }));
  if (choices === undefined) {
    out = [];
  } else if (choices.from === 'list') {
    out = choices.choices.map((choice) => ({
      value: choice.value,
      label: choice.label,
      ...(choice.help === undefined ? {} : { help: choice.help }),
    }));
  } else if (choices.from === 'facts') {
    const found = dotted(sources.facts, choices.fact);
    const values: Json[] = Array.isArray(found)
      ? found.filter((entry): entry is string => typeof entry === 'string')
      : typeof found === 'object' && found !== null
        ? Object.keys(found)
        : [];
    out = labelled(values, choices.labels);
  } else if (choices.from === 'elements') {
    out = labelled([...sources.elementIds(choices.kind)], choices.labels);
  } else {
    const found = valueAt(sources.root, choices.path);
    const values: Json[] =
      choices.keys === true
        ? typeof found === 'object' && found !== null && !Array.isArray(found)
          ? Object.keys(found)
          : []
        : Array.isArray(found)
          ? found.filter((entry) => typeof entry === 'string' || typeof entry === 'number')
          : [];
    out = labelled(values, choices.labels);
  }
  if (stored !== undefined && !out.some((choice) => sameJson(choice.value, stored))) {
    out = [{ value: stored, label: asTheGameWritesIt(stored) }, ...out];
  }
  return out;
}

// Addition 3: one of several shapes -------------------------------------------------------

/** The first shape whose `matches` holds for `value`, or -1. */
export function shapeIndex(
  shapes: readonly { matches: LayoutCondition }[],
  value: Json | undefined,
): number {
  return shapes.findIndex((shape) => conditionHolds(shape.matches, value));
}

// Addition 5: shown differently from stored -----------------------------------------------

/** The value a field shows for `stored`. */
export function shownValue(
  display: LayoutDisplay | undefined,
  stored: Json | undefined,
): Json | undefined {
  if (display === undefined) return stored;
  switch (display.type) {
    case 'offset':
      return typeof stored === 'number' ? stored + display.by : stored;
    case 'ticks':
      return typeof stored === 'number' ? stored / 20 : stored;
    case 'unit':
      return typeof stored === 'number' ? stored * (display.scale ?? 1) : stored;
    case 'defaultLeftOut':
      return stored === undefined ? display.default : stored;
    case 'emptyRemoves':
      return stored;
  }
}

/** One write: the pointer (from the part's place) and the value, `undefined` to remove. */
export interface StoredChange {
  path: string;
  value: Json | undefined;
}

/** What to write when the field at `path` is set to `shown`. */
export function storedChange(
  display: LayoutDisplay | undefined,
  path: string,
  shown: Json | undefined,
): StoredChange {
  if (display === undefined) return { path, value: shown };
  switch (display.type) {
    case 'offset':
      return { path, value: typeof shown === 'number' ? shown - display.by : shown };
    case 'ticks':
      return { path, value: typeof shown === 'number' ? Math.round(shown * 20) : shown };
    case 'unit': {
      const scale = display.scale ?? 1;
      return { path, value: typeof shown === 'number' && scale !== 0 ? shown / scale : shown };
    }
    case 'defaultLeftOut':
      return { path, value: sameJson(shown, display.default) ? undefined : shown };
    case 'emptyRemoves':
      return shown === undefined || shown === ''
        ? { path: display.path, value: undefined }
        : { path, value: shown };
  }
}

/** A count of ticks in minutes and seconds ("1 min 30 s"). */
export function ticksWords(ticks: number): string {
  const seconds = Math.round(ticks / 2) / 10;
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round((seconds - minutes * 60) * 10) / 10;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

// Addition 7: text with values ------------------------------------------------------------

/** What {@link fillText} fills in. */
export interface TextValues {
  /** The element's id. */
  id: string;
  /** The part's data. */
  root: Json | undefined;
}

/** `text` with `{id}`, `{namespace}`, `{name}` and `{/pointer}` filled in; `{{` is `{`. */
export function fillText(text: string, values: TextValues): string {
  const colon = values.id.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : values.id.slice(0, colon);
  const name = colon < 0 ? values.id : values.id.slice(colon + 1);
  return text.replace(/\{\{|\{([^{}]*)\}/g, (match, inner: string | undefined) => {
    if (match === '{{') return '{';
    if (inner === 'id') return values.id;
    if (inner === 'namespace') return namespace;
    if (inner === 'name') return name;
    if (inner?.startsWith('/') && POINTER.test(inner)) {
      const value = valueAt(values.root, inner);
      if (typeof value === 'string') return value;
      if (typeof value === 'number' || typeof value === 'boolean') return String(value);
      return '';
    }
    return match;
  });
}

// Reading a plugin's data -----------------------------------------------------------------

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJson = (value: unknown, depth = 0): value is Json => {
  if (depth > 32) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((entry) => isJson(entry, depth + 1));
  if (isRaw(value)) return Object.values(value).every((entry) => isJson(entry, depth + 1));
  return false;
};

class Refused extends Error {}

/** Reads the parts of a layout or section, checking every field's type. */
class LayoutReader {
  #parts = 0;

  text(value: unknown, at: string, optional = false): string | undefined {
    if (value === undefined && optional) return undefined;
    if (typeof value !== 'string') throw new Refused(`${at} must be text.`);
    if (value.length > LAYOUT_LIMITS.text) throw new Refused(`${at} is too long.`);
    return value;
  }

  pointer(value: unknown, at: string): string {
    const text = this.text(value, at) as string;
    if (!POINTER.test(text)) {
      throw new Refused(`${at} must be a path such as "/message", not ${JSON.stringify(text)}.`);
    }
    return text;
  }

  number(value: unknown, at: string): number | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Refused(`${at} must be a number.`);
    }
    return value;
  }

  json(value: unknown, at: string): Json {
    if (!isJson(value)) throw new Refused(`${at} must be JSON data.`);
    return value;
  }

  condition(value: unknown, at: string, depth = 0): LayoutCondition {
    if (!isRaw(value) || depth > LAYOUT_LIMITS.depth) {
      throw new Refused(`${at} must be a condition.`);
    }
    const list = (key: string) => {
      const items = value[key];
      if (!Array.isArray(items)) throw new Refused(`${at}.${key} must be a list.`);
      return items.map((entry, index) =>
        this.condition(entry, `${at}.${key}[${index}]`, depth + 1),
      );
    };
    if ('all' in value) return { all: list('all') };
    if ('any' in value) return { any: list('any') };
    if ('not' in value) return { not: this.condition(value.not, `${at}.not`, depth + 1) };
    const path = this.pointer(value.path, `${at}.path`);
    if ('equals' in value) return { path, equals: this.json(value.equals, `${at}.equals`) };
    if ('oneOf' in value) {
      if (!Array.isArray(value.oneOf)) throw new Refused(`${at}.oneOf must be a list.`);
      return { path, oneOf: value.oneOf.map((entry) => this.json(entry, `${at}.oneOf`)) };
    }
    if (typeof value.present === 'boolean') return { path, present: value.present };
    throw new Refused(`${at} must say equals, oneOf or present.`);
  }

  labels(value: unknown, at: string): Readonly<Record<string, string>> | undefined {
    if (value === undefined) return undefined;
    if (!isRaw(value) || !Object.values(value).every((entry) => typeof entry === 'string')) {
      throw new Refused(`${at} must map values to words.`);
    }
    return value as Record<string, string>;
  }

  choices(value: unknown, at: string): LayoutChoices {
    if (!isRaw(value)) throw new Refused(`${at} must say where the choices come from.`);
    const withLabels = <T extends object>(base: T) => {
      const labels = this.labels(value.labels, `${at}.labels`);
      return labels === undefined ? base : { ...base, labels };
    };
    switch (value.from) {
      case 'list': {
        if (!Array.isArray(value.choices)) throw new Refused(`${at}.choices must be a list.`);
        return {
          from: 'list',
          choices: value.choices.map((entry, index) => {
            const where = `${at}.choices[${index}]`;
            if (!isRaw(entry)) throw new Refused(`${where} must be a choice.`);
            const help = this.text(entry.help, `${where}.help`, true);
            return {
              value: this.json(entry.value, `${where}.value`),
              label: this.text(entry.label, `${where}.label`) as string,
              ...(help === undefined ? {} : { help }),
            };
          }),
        };
      }
      case 'facts':
        return withLabels({ from: 'facts', fact: this.text(value.fact, `${at}.fact`) as string });
      case 'elements':
        return withLabels({
          from: 'elements',
          kind: this.text(value.kind, `${at}.kind`) as string,
        });
      case 'data':
        return withLabels({
          from: 'data',
          path: this.pointer(value.path, `${at}.path`),
          ...(value.keys === true ? { keys: true } : {}),
        });
      default:
        throw new Refused(`${at}.from must be list, facts, elements or data.`);
    }
  }

  display(value: unknown, at: string): LayoutDisplay {
    if (!isRaw(value)) throw new Refused(`${at} must say how the value is shown.`);
    switch (value.type) {
      case 'offset':
        return { type: 'offset', by: this.number(value.by, `${at}.by`) ?? 0 };
      case 'ticks':
        return { type: 'ticks' };
      case 'unit': {
        const scale = this.number(value.scale, `${at}.scale`);
        return {
          type: 'unit',
          words: this.text(value.words, `${at}.words`) as string,
          ...(scale === undefined ? {} : { scale }),
        };
      }
      case 'defaultLeftOut':
        return { type: 'defaultLeftOut', default: this.json(value.default, `${at}.default`) };
      case 'emptyRemoves':
        return { type: 'emptyRemoves', path: this.pointer(value.path, `${at}.path`) };
      default:
        throw new Refused(
          `${at}.type must be offset, ticks, unit, defaultLeftOut or emptyRemoves.`,
        );
    }
  }

  items(value: unknown, at: string, depth: number): LayoutItem[] {
    if (!Array.isArray(value)) throw new Refused(`${at} must be a list of parts.`);
    if (depth > LAYOUT_LIMITS.depth) throw new Refused(`${at} is nested too deeply.`);
    return value.map((entry, index) => this.item(entry, `${at}[${index}]`, depth));
  }

  item(value: unknown, at: string, depth: number): LayoutItem {
    this.#parts += 1;
    if (this.#parts > LAYOUT_LIMITS.parts) {
      throw new Refused(`It has more than ${LAYOUT_LIMITS.parts} parts.`);
    }
    if (!isRaw(value)) throw new Refused(`${at} must be a part.`);
    const base: { help?: string; moreOptions?: boolean; shownWhen?: LayoutCondition } = {};
    const help = this.text(value.help, `${at}.help`, true);
    if (help !== undefined) base.help = help;
    if (value.moreOptions === true) base.moreOptions = true;
    if (value.shownWhen !== undefined) {
      base.shownWhen = this.condition(value.shownWhen, `${at}.shownWhen`);
    }
    switch (value.type) {
      case 'field': {
        const widget = value.widget;
        if (!(LAYOUT_WIDGETS as readonly unknown[]).includes(widget)) {
          throw new Refused(`${at}.widget must be one of ${LAYOUT_WIDGETS.join(', ')}.`);
        }
        const field: LayoutItem = {
          ...base,
          type: 'field',
          path: this.pointer(value.path, `${at}.path`),
          label: this.text(value.label, `${at}.label`) as string,
          widget: widget as LayoutWidget,
        };
        if (value.choices !== undefined)
          field.choices = this.choices(value.choices, `${at}.choices`);
        if (value.display !== undefined)
          field.display = this.display(value.display, `${at}.display`);
        for (const key of ['min', 'max', 'step'] as const) {
          const number = this.number(value[key], `${at}.${key}`);
          if (number !== undefined) field[key] = number;
        }
        for (const key of ['registry', 'folder', 'placeholder'] as const) {
          const text = this.text(value[key], `${at}.${key}`, true);
          if (text !== undefined) field[key] = text;
        }
        if (widget === 'choice' && field.choices === undefined) {
          throw new Refused(`${at} is a choice without choices.`);
        }
        return field;
      }
      case 'group': {
        const label = this.text(value.label, `${at}.label`, true);
        return {
          ...base,
          type: 'group',
          ...(label === undefined ? {} : { label }),
          items: this.items(value.items, `${at}.items`, depth + 1),
        };
      }
      case 'note': {
        const tone = value.tone;
        if (
          tone !== undefined &&
          !['normal', 'accent', 'muted', 'error', 'warning'].includes(tone as string)
        ) {
          throw new Refused(`${at}.tone is not a tone.`);
        }
        return {
          ...base,
          type: 'note',
          text: this.text(value.text, `${at}.text`) as string,
          ...(tone === undefined ? {} : { tone: tone as 'normal' }),
        };
      }
      case 'list': {
        const list: LayoutItem = {
          ...base,
          type: 'list',
          path: this.pointer(value.path, `${at}.path`),
          label: this.text(value.label, `${at}.label`) as string,
          items: this.items(value.items, `${at}.items`, depth + 1),
          newItem: this.json(value.newItem, `${at}.newItem`),
        };
        const rowLabel = this.text(value.rowLabel, `${at}.rowLabel`, true);
        if (rowLabel !== undefined) list.rowLabel = rowLabel;
        const min = this.number(value.min, `${at}.min`);
        const max = this.number(value.max, `${at}.max`);
        if (min !== undefined) list.min = min;
        if (max !== undefined) list.max = max;
        return list;
      }
      case 'oneOf': {
        if (!Array.isArray(value.shapes) || value.shapes.length === 0) {
          throw new Refused(`${at}.shapes must be a list of shapes.`);
        }
        return {
          ...base,
          type: 'oneOf',
          path: this.pointer(value.path, `${at}.path`),
          label: this.text(value.label, `${at}.label`) as string,
          shapes: value.shapes.map((shape, index) => {
            const where = `${at}.shapes[${index}]`;
            if (!isRaw(shape)) throw new Refused(`${where} must be a shape.`);
            return {
              label: this.text(shape.label, `${where}.label`) as string,
              value: this.json(shape.value, `${where}.value`),
              matches: this.condition(shape.matches, `${where}.matches`),
              ...(shape.items === undefined
                ? {}
                : { items: this.items(shape.items, `${where}.items`, depth + 1) }),
            };
          }),
        };
      }
      case 'optional':
        return {
          ...base,
          type: 'optional',
          path: this.pointer(value.path, `${at}.path`),
          label: this.text(value.label, `${at}.label`) as string,
          template: this.json(value.template, `${at}.template`),
          items: this.items(value.items, `${at}.items`, depth + 1),
        };
      default:
        throw new Refused(
          `${at}.type must be field, group, note, list, oneOf or optional, not ${JSON.stringify(value.type)}.`,
        );
    }
  }
}

function attempt<T>(read: () => T): Checked<T> {
  try {
    return { ok: true, value: read() };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, message: error.message };
    throw error;
  }
}

/** A plugin's `studioLayouts` entry, checked. */
export function readLayout(data: unknown): Checked<StudioLayout> {
  return attempt(() => {
    const reader = new LayoutReader();
    if (!isRaw(data)) throw new Refused('The layout must be an object.');
    const kind = reader.text(data.kind, 'kind') as string;
    if (!Array.isArray(data.sections) || data.sections.length === 0) {
      throw new Refused('sections must be a list with at least one section.');
    }
    const ids = new Set<string>();
    const sections = data.sections.map((raw, index): LayoutSection => {
      const at = `sections[${index}]`;
      if (!isRaw(raw)) throw new Refused(`${at} must be a section.`);
      const id = reader.text(raw.id, `${at}.id`) as string;
      if (ids.has(id)) throw new Refused(`Two sections are called ${id}.`);
      ids.add(id);
      const help = reader.text(raw.help, `${at}.help`, true);
      return {
        id,
        title: reader.text(raw.title, `${at}.title`) as string,
        ...(help === undefined ? {} : { help }),
        items: reader.items(raw.items, `${at}.items`, 0),
        ...(raw.shownWhen === undefined
          ? {}
          : { shownWhen: reader.condition(raw.shownWhen, `${at}.shownWhen`) }),
      };
    });
    return { kind, sections };
  });
}

/** A data section (`studioSections` with `items`), checked. */
export type DataSection = StudioSectionContribution & {
  items: readonly LayoutItem[];
  where: 'data' | 'meta';
};

/** A plugin's `studioSections` entry with `items`, checked. */
export function readDataSection(data: unknown): Checked<DataSection> {
  return attempt(() => {
    const reader = new LayoutReader();
    if (!isRaw(data)) throw new Refused('The section must be an object.');
    const where = data.where ?? 'data';
    if (where !== 'data' && where !== 'meta') throw new Refused('where must be data or meta.');
    const help = reader.text(data.help, 'help', true);
    return {
      id: reader.text(data.id, 'id') as string,
      kind: reader.text(data.kind, 'kind') as string,
      title: reader.text(data.title, 'title') as string,
      ...(help === undefined ? {} : { help }),
      where,
      items: reader.items(data.items, 'items', 0),
    };
  });
}

// Paths against the schema ----------------------------------------------------------------

const MAX_DISPATCH_KEYS = 512;

/** The schema nodes one step below `node` along `segment` (several for unions and dispatchers). */
function childNodes(node: SchemaNode, segment: string, depth = 0): SchemaNode[] {
  if (depth > 8) return [];
  const target = resolveNode(node);
  switch (target.kind) {
    case 'struct': {
      const out: SchemaNode[] = [];
      for (const field of target.fields) {
        if (field.key === segment || field.key === '*') out.push(field.type);
      }
      for (const spread of target.spreads) out.push(...childNodes(spread, segment, depth + 1));
      return out;
    }
    case 'dispatcher': {
      const keys = target.discriminator.length === 0 ? [''] : target.keys();
      const out: SchemaNode[] = [];
      for (const key of keys.slice(0, MAX_DISPATCH_KEYS)) {
        const member = target.dispatch(key);
        if (member !== undefined) out.push(...childNodes(member, segment, depth + 1));
      }
      return out;
    }
    case 'union':
      return target.members.flatMap((member) => childNodes(member, segment, depth + 1));
    case 'list':
      return segment === '-' || /^(0|[1-9][0-9]*)$/.test(segment) ? [target.item] : [];
    case 'tuple': {
      const item = /^(0|[1-9][0-9]*)$/.test(segment) ? target.items[Number(segment)] : undefined;
      return item === undefined ? [] : [item];
    }
    case 'any':
    case 'unsupported':
      return [target];
    default:
      return [];
  }
}

/** The schema nodes at `pointer` below any of `nodes`; empty when no node has the path. */
export function nodesAt(nodes: readonly SchemaNode[], pointer: string): SchemaNode[] {
  let current = [...nodes];
  for (const segment of pointerSegments(pointer)) {
    const next: SchemaNode[] = [];
    for (const node of current) next.push(...childNodes(node, segment));
    current = [...new Set(next)].slice(0, 64);
    if (current.length === 0) return [];
  }
  return current;
}

/** Whether the value at a place may be a number (for the colour widget). */
export function holdsNumber(nodes: readonly SchemaNode[]): boolean {
  return nodes.some((node) => resolveNode(node).kind === 'number');
}

/** The registry an id field names in the schema, if it does. */
export function idRegistryOf(nodes: readonly SchemaNode[]): string | undefined {
  for (const node of nodes) {
    const target = resolveNode(node);
    if (target.kind === 'string' && target.idRegistry !== undefined) return target.idRegistry;
  }
  return undefined;
}

/** The paths a condition names, from its part. */
function conditionPaths(condition: LayoutCondition | undefined): string[] {
  if (condition === undefined) return [];
  if ('all' in condition) return condition.all.flatMap(conditionPaths);
  if ('any' in condition) return condition.any.flatMap(conditionPaths);
  if ('not' in condition) return conditionPaths(condition.not);
  return [condition.path];
}

/**
 * The first path the parts name that the schema lacks, as a full pointer from the element's
 * data, or `null` when every path is there.
 *
 * @param items - The parts.
 * @param nodes - The schema nodes of the parts' place.
 * @param base - The parts' place, for the message.
 */
export function missingPath(
  items: readonly LayoutItem[],
  nodes: readonly SchemaNode[],
  base = '',
): string | null {
  const lacks = (path: string, from: readonly SchemaNode[] = nodes, at = base) =>
    path !== '' && nodesAt(from, path).length === 0 ? joinPointer(at, path) : null;
  for (const item of items) {
    for (const path of conditionPaths(item.shownWhen)) {
      const missing = lacks(path);
      if (missing !== null) return missing;
    }
    switch (item.type) {
      case 'note':
        break;
      case 'group': {
        const missing = missingPath(item.items, nodes, base);
        if (missing !== null) return missing;
        break;
      }
      case 'field': {
        const missing =
          lacks(item.path) ??
          (item.display?.type === 'emptyRemoves' ? lacks(item.display.path) : null) ??
          (item.choices?.from === 'data' ? lacks(item.choices.path) : null);
        if (missing !== null) return missing;
        break;
      }
      case 'list': {
        const missing = lacks(item.path);
        if (missing !== null) return missing;
        const rows = nodesAt(nodesAt(nodes, item.path), '/0');
        const inner = missingPath(item.items, rows, joinPointer(base, `${item.path}/0`));
        if (inner !== null) return inner;
        break;
      }
      case 'optional': {
        const missing = lacks(item.path);
        if (missing !== null) return missing;
        const inner = missingPath(
          item.items,
          nodesAt(nodes, item.path),
          joinPointer(base, item.path),
        );
        if (inner !== null) return inner;
        break;
      }
      case 'oneOf': {
        const missing = lacks(item.path);
        if (missing !== null) return missing;
        const at = nodesAt(nodes, item.path);
        const place = joinPointer(base, item.path);
        for (const shape of item.shapes) {
          for (const path of conditionPaths(shape.matches)) {
            const lacking = lacks(path, at, place);
            if (lacking !== null) return lacking;
          }
          const inner = missingPath(shape.items ?? [], at, place);
          if (inner !== null) return inner;
        }
        break;
      }
    }
  }
  return null;
}

/** Every field path of the parts, from the element's data (for tests and coverage). */
export function fieldPaths(items: readonly LayoutItem[], base = ''): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (item.type === 'field') out.push(joinPointer(base, item.path));
    else if (item.type === 'group') out.push(...fieldPaths(item.items, base));
    else if (item.type === 'list') out.push(...fieldPaths(item.items, `${base}${item.path}/0`));
    else if (item.type === 'optional') out.push(...fieldPaths(item.items, `${base}${item.path}`));
    else if (item.type === 'oneOf') {
      out.push(joinPointer(base, item.path));
      for (const shape of item.shapes)
        out.push(...fieldPaths(shape.items ?? [], `${base}${item.path}`));
    }
  }
  return out;
}

/**
 * Reads a layout and checks it against the kind's schema: the layout, or why it is refused (a
 * path the schema lacks is named).
 */
export function checkLayout(data: unknown, node: SchemaNode): Checked<StudioLayout> {
  const read = readLayout(data);
  if (!read.ok) return read;
  for (const section of read.value.sections) {
    const missing =
      conditionPaths(section.shownWhen).find((path) => nodesAt([node], path).length === 0) ??
      missingPath(section.items, [node]);
    if (missing !== null && missing !== undefined) {
      return { ok: false, message: `It names ${missing}, which this kind does not have.` };
    }
  }
  return read;
}

/** Reads a data section; with `where: 'data'`, checks its paths against the kind's schema. */
export function checkDataSection(data: unknown, node: SchemaNode): Checked<DataSection> {
  const read = readDataSection(data);
  if (!read.ok || read.value.where === 'meta') return read;
  const missing = missingPath(read.value.items, [node]);
  return missing === null
    ? read
    : { ok: false, message: `It names ${missing}, which this kind does not have.` };
}

// Colours ---------------------------------------------------------------------------------

/** `#rrggbb` for a stored colour (an integer or `#rrggbb`), else `null`. */
export function colourHex(value: Json | undefined): string | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffff) {
    return `#${value.toString(16).padStart(6, '0')}`;
  }
  if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  return null;
}
