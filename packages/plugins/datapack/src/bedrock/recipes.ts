/**
 * `minecraft:recipe` to a Bedrock recipe, and an item tag as recipe ingredients (ADR 0155 D6, A3, A4).
 *
 * - Each Java type the facts pair (`recipes.types`) goes as its Bedrock definition with the
 *   facts' station tags; stonecutting goes as a shapeless recipe with the `stonecutter` tag.
 * - Vanilla items are `item` references the host resolves (A4). Shaped and shapeless recipes
 *   name an item by its name only: the schemas package at the paired version says recipes do not
 *   read `data` from format 1.20.0, so an ingredient or result with a data value other than 0
 *   leaves the recipe out (`data-value`). A furnace's input carries it (`name:data`, the
 *   schemas package's furnace input); its output, a smithing recipe's items and a recipe's
 *   result take a name only.
 * - A vanilla item tag is an `item_tag` reference (the facts' tag list); a project item tag is
 *   expanded into its members, since Bedrock knows a project tag only from item files that
 *   declare it. Java's choices (a list, a project tag) become one recipe per choice, up to
 *   {@link MOST_RECIPES}, because Bedrock takes one item or one tag in each place.
 * - `unlock` by the facts' `AlwaysUnlocked` context, as one object (`{ "context": ... }`): a data
 *   pack recipe is craftable in Java without being unlocked. Bedrock Dedicated Server 1.26.71.1
 *   refuses the context inside a list (B1445: "has an invalid unlock ingredient").
 *
 * - A furnace, blast furnace, smoker or campfire recipe whose input Minecraft's own Bedrock
 *   recipes already cook at that station (the facts' `cookedByMinecraft`, measured on a Bedrock
 *   Dedicated Server) is left out: Bedrock keeps one furnace recipe for each input at a station
 *   and logs the other as a skipped duplicate (ADR 0160 F22, FX15). A campfire recipe whose input
 *   clashes at only one of its two campfires goes to the other. A crafting recipe with the same
 *   ingredients as one of Minecraft's is kept: Bedrock adds both, with a warning.
 *
 * An item tag element writes nothing of its own: it goes with the recipes that use it.
 */
import {
  type BedrockFile,
  type BedrockLeftOut,
  type BedrockLeftOutReason,
  type BedrockLowerContext,
  type BedrockLowering,
  bedrockRef,
  type Element,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';

/** The most Bedrock recipes one Java recipe's choices may become. */
export const MOST_RECIPES = 16;

/** The `unlock` context that keeps a recipe craftable from the start. */
const ALWAYS = 'AlwaysUnlocked';

const NONE: BedrockLowering = { files: [], entries: [], leftOut: [] };

/** A furnace station tag in words, with its article. */
const STATIONS: Readonly<Record<string, string>> = {
  blast_furnace: 'a blast furnace',
  campfire: 'a campfire',
  furnace: 'a furnace',
  smoker: 'a smoker',
  soul_campfire: 'a soul campfire',
};

/** A station tag in words. */
function stationWords(tag: string): string {
  return STATIONS[tag] ?? `a ${tag.replaceAll('_', ' ')}`;
}

/** Whether a value is a JSON object. */
export function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An id with its namespace (`minecraft` when it has none). */
export function withNamespace(id: string): string {
  return id.includes(':') ? id : `minecraft:${id}`;
}

/** An id's namespace and path. */
export function splitId(id: string): { namespace: string; path: string } {
  const full = withNamespace(id);
  const colon = full.indexOf(':');
  return { namespace: full.slice(0, colon), path: full.slice(colon + 1) };
}

/** A whole element left out. */
export function wholly(
  element: Element,
  reason: BedrockLeftOutReason,
  words: string,
): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason, words }],
  };
}

/** One choice as written: an item id, `#tag`, or Java's older `{ item }` and `{ tag }`. */
function choiceOf(value: Json): string | undefined {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return undefined;
  if (typeof value.item === 'string') return value.item;
  return typeof value.tag === 'string' ? `#${value.tag}` : undefined;
}

/**
 * An ingredient's choices: items and vanilla tags, a project tag replaced by its members (its
 * nested project tags too), each once in the order written.
 */
function choicesOf(ingredient: Json, context: BedrockLowerContext): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (written: string): void => {
    const tag = written.startsWith('#');
    const id = withNamespace(tag ? written.slice(1) : written);
    const key = tag ? `#${id}` : id;
    if (seen.has(key)) return;
    seen.add(key);
    const project = tag ? context.projectElement('minecraft:tag/item', id) : undefined;
    if (project === undefined || splitId(id).namespace === 'minecraft') {
      out.push(key);
      return;
    }
    const values = isRecord(project.data) ? project.data.values : undefined;
    for (const value of Array.isArray(values) ? values : []) {
      const member = isRecord(value) ? value.id : value;
      if (typeof member === 'string') add(member);
    }
  };
  for (const one of Array.isArray(ingredient) ? ingredient : [ingredient]) {
    const choice = choiceOf(one);
    if (choice !== undefined) add(choice);
  }
  return out;
}

/** A key as one token of a JSON pointer (RFC 6901: `~` and `/` escaped). */
export function pointerToken(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

/** A shaped or shapeless recipe's item or tag, with the place of its slot in the recipe. */
function craftingItem(choice: string, at: string | undefined): JsonObject {
  return choice.startsWith('#')
    ? { tag: bedrockRef('item_tag', choice, undefined, at) }
    : { item: bedrockRef('item', choice, undefined, at) };
}

/**
 * What a recipe makes: Java's `result` as an id, a count, whether it carries components, and
 * where the id is in the recipe's data.
 */
function resultOf(value: Json | undefined): {
  id: string;
  count: number;
  extras: boolean;
  at: string;
} {
  if (typeof value === 'string') {
    return { id: withNamespace(value), count: 1, extras: false, at: '/result' };
  }
  const result = isRecord(value) ? value : {};
  const id = typeof result.id === 'string' ? result.id : result.item;
  const components = result.components;
  return {
    id: withNamespace(typeof id === 'string' ? id : ''),
    count: typeof result.count === 'number' ? result.count : 1,
    extras: isRecord(components) && Object.keys(components).length > 0,
    at: typeof result.id === 'string' ? '/result/id' : '/result/item',
  };
}

/** Every combination of the slots' choices, in order (the first slot changing slowest). */
function combinations(slots: readonly (readonly string[])[]): string[][] {
  let out: string[][] = [[]];
  for (const choices of slots) out = out.flatMap((done) => choices.map((one) => [...done, one]));
  return out;
}

/** The recipe's part of the add-on. */
export function lowerRecipe(element: Element, context: BedrockLowerContext): BedrockLowering {
  if (element.kind !== 'minecraft:recipe') return NONE;
  const { facts } = context;
  const data = isRecord(element.data) ? element.data : {};
  const type = withNamespace(typeof data.type === 'string' ? data.type : '');
  const twin = facts.recipes.types[type];
  const name = splitId(type).path.replaceAll('_', ' ');
  if (twin === undefined) {
    return wholly(element, 'no-twin', `Bedrock has no ${name} recipe that MSM writes.`);
  }
  const result = resultOf(data.result);
  if (result.extras) {
    return wholly(
      element,
      'no-component',
      'What it makes carries extras Bedrock recipes cannot give.',
    );
  }
  const shaped = type === 'minecraft:crafting_shaped';
  const shapeless = type === 'minecraft:crafting_shapeless' || type === 'minecraft:stonecutting';
  const smithing = type === 'minecraft:smithing_transform';
  const key = isRecord(data.key) ? data.key : {};
  const keys = Object.keys(key).sort();
  const written: Json[] = shaped
    ? keys.map((one) => key[one] ?? null)
    : type === 'minecraft:crafting_shapeless'
      ? Array.isArray(data.ingredients)
        ? data.ingredients
        : []
      : smithing
        ? [data.template ?? null, data.base ?? null, data.addition ?? null]
        : [data.ingredient ?? null];
  // Where each slot is in the recipe's data (ADR 0160 D6), for the references made from it.
  const places: (string | undefined)[] = shaped
    ? keys.map((one) => `/key/${pointerToken(one)}`)
    : type === 'minecraft:crafting_shapeless'
      ? written.map((_, index) => `/ingredients/${index}`)
      : smithing
        ? ['template', 'base', 'addition'].map((one) =>
            data[one] === undefined ? undefined : `/${one}`,
          )
        : [data.ingredient === undefined ? undefined : '/ingredient'];
  const slots = written.map((one) => choicesOf(one, context));
  if (slots.some((one) => one.length === 0) || result.id === 'minecraft:') {
    return wholly(element, 'missing-name', 'One of its items names nothing.');
  }
  if (!shaped && !shapeless && slots.some((one) => one.some((c) => c.startsWith('#')))) {
    return wholly(
      element,
      'no-component',
      "Bedrock's furnace and smithing recipes take one item in each place, not an item tag.",
    );
  }
  const count = slots.reduce((total, one) => total * one.length, 1);
  if (count > MOST_RECIPES) {
    return wholly(
      element,
      'too-large',
      `Bedrock takes one item or tag in each place, and its choices would make ${count} recipes.`,
    );
  }
  let variants = combinations(slots);
  if (shapeless) {
    const seen = new Set<string>();
    variants = variants.filter((one) => {
      const sorted = JSON.stringify([...one].sort());
      if (seen.has(sorted)) return false;
      seen.add(sorted);
      return true;
    });
  }
  // A furnace recipe goes only to the stations where Minecraft's own does not cook its input.
  const furnace = !shaped && !shapeless && !smithing;
  const cooked = furnace ? facts.recipes.cookedByMinecraft : undefined;
  const stationsOf = (choices: readonly string[]): string[] =>
    twin.tags.filter((tag) => !(cooked?.[tag] ?? []).includes(choices[0] ?? ''));
  const clashes = variants.filter((one) => stationsOf(one).length < twin.tags.length);
  let droppedChoices = 0;
  if (clashes.length > 0) {
    const kept = variants.filter((one) => stationsOf(one).length > 0);
    const first = clashes[0] ?? [];
    const where = stationWords(twin.tags.find((tag) => !stationsOf(first).includes(tag)) ?? '');
    const lead =
      `Bedrock keeps one recipe for each thing ${where} cooks, and Minecraft's own ` +
      `recipes already cook ${clashes.length === 1 ? 'this' : 'these'} in ${where}`;
    if (kept.length === 0) {
      return {
        files: [],
        entries: [],
        leftOut: [
          {
            element: { id: element.id, kind: element.kind },
            reason: 'minecraft-content',
            words: `${lead}, so yours is left out. Pick another thing to cook to make it on Bedrock.`,
            ...(places[0] === undefined ? {} : { at: places[0] }),
          },
        ],
      };
    }
    droppedChoices = variants.length - kept.length;
    variants = kept;
  }
  const colon = context.bedrockId.indexOf(':');
  const namespace = context.bedrockId.slice(0, colon);
  const base = context.bedrockId.slice(colon + 1);
  const unlock = facts.recipes.unlockContexts.includes(ALWAYS) ? { context: ALWAYS } : undefined;
  const files: BedrockFile[] = variants.map((choices, index) => {
    const suffix = index === 0 ? '' : `_${index + 1}`;
    const body: JsonObject = {
      description: { identifier: `${namespace}:${base}${suffix}` },
      tags: furnace ? stationsOf(choices) : [...twin.tags],
    };
    if (shaped || shapeless) {
      if (typeof data.group === 'string' && data.group !== '') body.group = data.group;
      if (shaped) {
        body.pattern = Array.isArray(data.pattern) ? data.pattern : [];
        body.key = Object.fromEntries(
          keys.map((one, i) => [one, craftingItem(choices[i] ?? '', places[i])]),
        );
      } else body.ingredients = choices.map((one, i) => craftingItem(one, places[i]));
      if (unlock !== undefined) body.unlock = unlock;
      body.result = {
        item: bedrockRef('item', result.id, undefined, result.at),
        ...(result.count > 1 ? { count: result.count } : {}),
      };
    } else if (smithing) {
      body.template = bedrockRef('item', choices[0] ?? '', undefined, places[0]);
      body.base = bedrockRef('item', choices[1] ?? '', undefined, places[1]);
      body.addition = bedrockRef('item', choices[2] ?? '', undefined, places[2]);
      body.result = bedrockRef('item', result.id, undefined, result.at);
    } else {
      body.input = bedrockRef('item', choices[0] ?? '', 'key', places[0]);
      body.output = bedrockRef('item', result.id, undefined, result.at);
    }
    return {
      pack: 'behaviour',
      path: `${facts.paths.behaviour.recipes}/${namespace}/${base}${suffix}.json`,
      contents: { json: { format_version: facts.formatVersions.recipe, [twin.definition]: body } },
    };
  });
  const leftOut: BedrockLeftOut[] = [];
  const note = (
    part: string,
    words: string,
    at: string | undefined,
    reason: BedrockLeftOutReason = 'no-component',
  ): void => {
    leftOut.push({
      element: { id: element.id, kind: element.kind },
      part,
      reason,
      words,
      ...(at === undefined ? {} : { at }),
    });
  };
  if (files.length > 1) {
    note(
      'its choices of item',
      `Bedrock takes one item or tag in each place, so it goes as ${files.length} recipes, one for each choice.`,
      places[slots.findIndex((one) => one.length > 1)],
    );
  }
  if (droppedChoices > 0) {
    const which =
      droppedChoices === 1
        ? 'one of its choices there, so that one is'
        : `${droppedChoices} of its choices there, so those are`;
    note(
      'some of its choices',
      `Bedrock keeps one recipe for each thing ${stationWords(twin.tags[0] ?? '')} cooks, and ` +
        `Minecraft's own recipes already cook ${which} left out.`,
      places[0],
      'minecraft-content',
    );
  }
  const narrowed = variants.find((one) => stationsOf(one).length < twin.tags.length);
  if (narrowed !== undefined) {
    const left = twin.tags.filter((tag) => !stationsOf(narrowed).includes(tag));
    const goes = stationsOf(narrowed);
    note(
      'where it cooks',
      `Minecraft's own recipes already cook this in ${left.map(stationWords).join(' and ')}, and ` +
        `Bedrock keeps one recipe for each thing it cooks, so yours goes only to ` +
        `${goes.map(stationWords).join(' and ')}.`,
      places[0],
      'minecraft-content',
    );
  }
  if (!shaped && !shapeless && result.count > 1) {
    note(
      'how many it makes',
      `Bedrock's furnace and smithing recipes make one at a time, not ${result.count}.`,
      '/result/count',
    );
  }
  if (
    !shaped &&
    !shapeless &&
    !smithing &&
    (data.cookingtime !== undefined || data.experience !== undefined)
  ) {
    note(
      'its cooking time and experience',
      "Bedrock's furnaces use their own time and experience.",
      data.cookingtime === undefined ? '/experience' : '/cookingtime',
    );
  }
  return { files, entries: [], leftOut };
}
