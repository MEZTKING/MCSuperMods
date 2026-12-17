/**
 * What a template's card says (ADR 0161 D4, D7; B1460), from its `template.json` alone, so the
 * card of **Open a template…**, Settings > **Templates** and (later) the catalogue's card say it
 * alike: **What it adds** (each kind in words with its count), **Works on**, **Needs**, the maker,
 * the licence in words and "Has scripts".
 *
 * @packageDocumentation
 */

import type { TemplateManifest } from '@msm/core/template';
import { targetById } from '@msm/targets';
import { kindWord } from '../gather';
import { editionsWords } from '../words';
import { byWords, licenceWords, minecraftWords, needsPluginWords, USE_WORDS } from './words';

/** The card's lines. */
export interface TemplateCardLines {
  readonly title: string;
  readonly description: string;
  /** "2 blocks", "1 recipe", …, largest first, then by name. */
  readonly adds: readonly string[];
  /** "Java" or "Java and Bedrock", then the Minecraft versions it was checked on. */
  readonly worksOn: readonly string[];
  /** The plugins it needs, or the one sentence that it needs none. */
  readonly needs: readonly string[];
  readonly by: string;
  readonly licence: string;
  readonly hasScripts: boolean;
}

/** A kind's words with its count: "1 block", "3 loot tables". */
export function countWords(kind: string, count: number): string {
  const word = kindWord(kind);
  if (count === 1) return `1 ${word}`;
  const plural = /(s|x|ch|sh)$/.test(word)
    ? `${word}es`
    : /[^aeiou]y$/.test(word)
      ? `${word.slice(0, -1)}ies`
      : `${word}s`;
  return `${count} ${plural}`;
}

/** The card's lines of a template. */
export function templateCardLines(manifest: TemplateManifest): TemplateCardLines {
  const adds = Object.entries(manifest.elements)
    .sort(([a, x], [b, y]) => y - x || kindWord(a).localeCompare(kindWord(b)))
    .map(([kind, count]) => countWords(kind, count));
  const versions = minecraftWords(
    manifest.targets.map((id) => targetById(id)?.target.mcVersion ?? id),
  );
  const plugins = Object.entries(manifest.plugins).sort(([a], [b]) => a.localeCompare(b));
  return {
    title: manifest.title,
    description: manifest.description,
    adds,
    worksOn: [editionsWords(manifest.editions), ...(versions === '' ? [] : [versions])],
    needs:
      plugins.length === 0
        ? [USE_WORDS.needsNothing]
        : plugins.map(([id, range]) => needsPluginWords(id, range)),
    by: byWords(manifest.author),
    licence: licenceWords(manifest.licence),
    hasScripts: manifest.hasScripts,
  };
}
