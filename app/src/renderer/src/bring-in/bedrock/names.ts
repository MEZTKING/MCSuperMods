/**
 * Bedrock's names read back into Java's (ADR 0151 R4, ADR 0155 D16): the add-on facts the export
 * writes with, read in reverse. A Bedrock language code to the Java locale paired with it, a
 * `.lang` key in the facts' key forms to Java's key of the same thing, a picture folder to Java's,
 * and the names an MSM export wrote (`<namespace>/…` below each folder, `<namespace>.<path>`
 * sound events) back to their namespace. No Bedrock or Java name is typed here: every one is a
 * fact. Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts, BedrockReadingFacts } from '@msm/plugin-api';
import type { BringInBedrockPack } from '../../../../shared/bring-in';

/** The facts' reading part, which every built-in target gives (plugin API 1.53.0). */
export function readingOf(facts: BedrockAddonFacts): BedrockReadingFacts {
  if (facts.reading === undefined) {
    throw new Error('These Bedrock facts have no reading part.');
  }
  return facts.reading;
}

/** The Java locale paired with a Bedrock language code, or `null` when Java has none. */
export function javaLocaleOf(code: string, facts: BedrockAddonFacts): string | null {
  for (const [locale, paired] of Object.entries(facts.languages.fromJava)) {
    if (paired === code) return locale;
  }
  return null;
}

/** A key form with `<identifier>` as a pattern taking any identifier. */
function formPattern(form: string, hole: string): RegExp {
  const [before = '', after = ''] = form.split(hole);
  const quote = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${quote(before)}(.+)${quote(after)}$`);
}

/** What a Bedrock `.lang` key becomes in Java. */
export type JavaKeyAnswer =
  /** Java's key, or the same key when it names no thing. */
  | { key: string }
  /** The pack's own name or description. */
  | { pack: 'name' | 'description' }
  /** It names one of Bedrock's own things, which MSM cannot match to Java's yet. */
  | { own: true };

/** The thing forms, the spawn egg first (its form is an item key too). */
const THING_FORMS = ['spawnEgg', 'block', 'item', 'entity'] as const;

/**
 * Java's key of a Bedrock key: a key in one of the facts' thing forms whose identifier has a
 * namespace of its own becomes Java's key form of that thing (`tile.ns:stone.name` to
 * `block.ns.stone`); one of Bedrock's own things (no namespace, or a reserved one) is named as
 * such; the pack's name and description keys are the pack's; any other key stays as it is.
 */
export function javaKeyOf(key: string, facts: BedrockAddonFacts): JavaKeyAnswer {
  const keys = facts.languages.keys;
  if (key === keys.packName) return { pack: 'name' };
  if (key === keys.packDescription) return { pack: 'description' };
  const java = readingOf(facts).javaKeys;
  for (const form of THING_FORMS) {
    const match = formPattern(keys[form], '<identifier>').exec(key);
    if (match === null) continue;
    const identifier = match[1] ?? '';
    const colon = identifier.indexOf(':');
    if (colon <= 0 || colon === identifier.length - 1) return { own: true };
    const namespace = identifier.slice(0, colon);
    if (facts.identifiers.reserved.includes(namespace)) return { own: true };
    const path = identifier.slice(colon + 1);
    return { key: java[form].replace('<namespace>', namespace).replace('<path>', path) };
  }
  return { key };
}

/** Whether MSM's own export wrote the pack (the facts' `generated_with` name). */
export function madeByMsm(pack: BringInBedrockPack, facts: BedrockAddonFacts): boolean {
  return pack.generatedWith.includes(facts.manifest.generatedWith);
}

/**
 * The namespace and path of a name below an MSM export's folder: its first part is the
 * namespace (`ruby_mod/ruby_block` to `ruby_mod` and `ruby_block`), or `null` without one.
 */
export function splitMsmName(name: string): { namespace: string; path: string } | null {
  const slash = name.indexOf('/');
  if (slash <= 0 || slash === name.length - 1) return null;
  return { namespace: name.slice(0, slash), path: name.slice(slash + 1) };
}

/**
 * Java's sound event of a Bedrock one: an MSM export's `<namespace>.<path>` back to its namespace
 * (ADR 0155 D10 writes `ns:a/b` as `ns.a.b`, so the path keeps its dots), any other event in the
 * new mod's namespace with its name as the path.
 */
export function javaSoundEventOf(
  name: string,
  fromMsm: boolean,
  namespace: string,
): { namespace: string; path: string } {
  if (fromMsm) {
    const dot = name.indexOf('.');
    if (dot > 0 && dot < name.length - 1) {
      return { namespace: name.slice(0, dot), path: name.slice(dot + 1) };
    }
  }
  return { namespace, path: name };
}
