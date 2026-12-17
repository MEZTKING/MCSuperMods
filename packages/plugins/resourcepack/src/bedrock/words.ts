/**
 * `minecraft:lang` to Bedrock's language lines (ADR 0155 D6, A3; B1304).
 *
 * A language element (`<ns>:<locale>`) gives one `language` entry a line, in the resource pack,
 * under the Bedrock code its Java locale has in the facts (`fromJava`: 28 by the same code,
 * `no_no` to `nb_NO`); a locale Bedrock lacks leaves the element out by name. A Java key of a
 * block, an item, a mob or a mob's spawn egg is written in the facts' key form for its Bedrock
 * identifier (`block.ruby_mod.ruby_block` to `tile.ruby_mod:ruby_block.name`); a key of Minecraft's
 * own things is left out (EL10); any other key goes as it is (a function's text may name it).
 * A line break in the words becomes a space, named.
 */
import type {
  BedrockAddonFacts,
  BedrockLeftOut,
  BedrockLowerContext,
  BedrockLowering,
  BedrockSharedEntry,
  Element,
} from '@msm/plugin-api';
import { token } from './pointer';

/** The Java key forms and the facts' key each becomes. */
const FORMS = [
  ['block', 'block'],
  ['item', 'item'],
  ['entity', 'entity'],
] as const;

/** Java's spawn egg item path ending (`<mob>_spawn_egg`). */
const SPAWN_EGG = '_spawn_egg';

/** A Java path or namespace with the characters Bedrock does not take replaced (A8). */
export function bedrockName(text: string, facts: BedrockAddonFacts): string {
  const { replaced, replacement } = facts.identifiers;
  let out = '';
  for (const char of text) out += replaced.includes(char) ? replacement : char;
  return out;
}

/** The namespace and path of an element id. */
function split(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  return colon < 0
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
}

/** What a Java language key becomes: a Bedrock key, the same key, or left out as Minecraft's. */
type KeyAnswer = { key: string } | { minecraft: true };

/**
 * The Bedrock key of a Java language key. A key `<form>.<ns>.<path>` (the path's `/` written as
 * `.` by Java) names the thing `<ns>:<path>`; Bedrock's identifier replaces `/` and `.` alike, so
 * the dotted path gives the same identifier.
 */
export function bedrockKey(
  javaKey: string,
  facts: BedrockAddonFacts,
  isEntity: (id: string) => boolean,
): KeyAnswer {
  const keys = facts.languages.keys;
  for (const [form, factKey] of FORMS) {
    if (!javaKey.startsWith(`${form}.`)) continue;
    const rest = javaKey.slice(form.length + 1);
    const dot = rest.indexOf('.');
    if (dot <= 0 || dot === rest.length - 1) return { key: javaKey };
    const namespace = rest.slice(0, dot);
    const path = rest.slice(dot + 1);
    if (facts.identifiers.reserved.includes(namespace)) return { minecraft: true };
    const id = (p: string): string => `${bedrockName(namespace, facts)}:${bedrockName(p, facts)}`;
    if (form === 'item' && path.endsWith(SPAWN_EGG)) {
      const mob = path.slice(0, -SPAWN_EGG.length);
      if (isEntity(`${namespace}:${mob}`))
        return { key: keys.spawnEgg.replace('<identifier>', id(mob)) };
    }
    return { key: keys[factKey].replace('<identifier>', id(path)) };
  }
  return { key: javaKey };
}

/** The language file's part of the add-on. */
export function lowerWords(element: Element, context: BedrockLowerContext): BedrockLowering {
  const { facts } = context;
  const ref = { id: element.id, kind: element.kind };
  const { path: locale } = split(element.id);
  const data =
    element.data !== null && typeof element.data === 'object' && !Array.isArray(element.data)
      ? element.data
      : {};
  if (!Object.values(data).some((text) => typeof text === 'string')) {
    return { files: [], entries: [], leftOut: [] };
  }
  const code = facts.languages.fromJava[locale.toLowerCase()];
  if (code === undefined) {
    return {
      files: [],
      entries: [],
      leftOut: [
        {
          element: ref,
          reason: 'language',
          words: `Bedrock has no language for the Java locale ${locale}.`,
        },
      ],
    };
  }
  const isEntity = (id: string): boolean => context.projectElement('msm:entity', id) !== undefined;
  const entries: BedrockSharedEntry[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const minecraft: string[] = [];
  const broken: string[] = [];
  for (const javaKey of Object.keys(data).sort()) {
    const text = data[javaKey];
    if (typeof text !== 'string') continue;
    const answer = bedrockKey(javaKey, facts, isEntity);
    if ('minecraft' in answer) {
      minecraft.push(javaKey);
      continue;
    }
    if (/[\r\n]/.test(text)) broken.push(javaKey);
    entries.push({ kind: 'language', pack: 'resources', code, key: answer.key, text });
  }
  if (minecraft.length > 0) {
    leftOut.push({
      element: ref,
      part: minecraft.length === 1 ? `the line ${minecraft[0]}` : `${minecraft.length} lines`,
      reason: 'minecraft-content',
      words: "Words for Minecraft's own blocks, items and mobs stay in the Java edition.",
      // Several lines are marked at the first of them.
      at: `/${token(minecraft[0] as string)}`,
    });
  }
  for (const key of broken) {
    leftOut.push({
      element: ref,
      part: `the line ${key}`,
      reason: 'formatting',
      words: 'A Bedrock language line is one line, so its line breaks become spaces.',
      at: `/${token(key)}`,
    });
  }
  if (entries.length === 0 && leftOut.length > 0) {
    return {
      files: [],
      entries: [],
      leftOut: [{ element: ref, reason: 'minecraft-content', words: leftOut[0]?.words ?? '' }],
    };
  }
  return { files: [], entries, leftOut };
}
