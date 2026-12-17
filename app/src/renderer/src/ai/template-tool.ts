/**
 * The AI helper's read-only `find_template` (ADR 0161 D10; B1463): templates other people shared
 * in the catalogue, read from the templates index main keeps (`templates:catalogue` with
 * `refresh: 'never'`, so asking makes no request), matched against the helper's words by the
 * search engine's text half (British and American spellings folded, the light stemmer, a word
 * that begins a word of the card), each with Get more's card in words: what it adds,
 * works on and needs, the maker, the licence and "Has scripts". Nothing while the catalogue is
 * not open; recalled versions and versions marked by the re-check are never named. It never
 * downloads, keeps or adds a template: the user does, from Get more's **Templates** with **See
 * it** and **Add to my mod**.
 *
 * The executor's handler only loads this chunk and calls {@link findTemplate}, so the first paint
 * carries no more than that.
 *
 * @packageDocumentation
 */

import type { FindTemplateInput } from '@msm/ai';
import { fold, isStopWord, stem } from '@msm/search/text';
import type { TemplateCatalogueView } from '../../../shared/templates';
import {
  listedManifest,
  TEMPLATE_CATALOGUE_WORDS,
  type TemplateCatalogueCard,
  templateCards,
  templateCardTexts,
} from '../components/plugins/template-catalogue';
import { templateCardLines } from '../templates/use/card';
import type { TemplateToolReader } from './tool-executor';

export type { TemplateToolReader };

/** Where the user sees a template and adds it (Get more's own words). */
export const FIND_TEMPLATE_WHERE = `Settings, Plugins, Get more, "${TEMPLATE_CATALOGUE_WORDS.templates}": the template's "${TEMPLATE_CATALOGUE_WORDS.seeIt}" shows it, and only the user presses "${TEMPLATE_CATALOGUE_WORDS.addToMyMod}".`;

/** The answer when the catalogue is not open (no key ships yet, or no window). */
export const FIND_TEMPLATE_NOT_OPEN =
  'The catalogue is not open yet: there is no template to name.';

/** Words that say "a template" and nothing about which. */
const GENERIC = new Set(['template', 'templates', 'catalogue', 'catalog', 'community', 'shared']);

/** One template as the tool names it. */
export interface FindTemplateItem {
  readonly id: string;
  readonly title: string;
  readonly sentence: string;
  readonly category: string;
  readonly version: string;
  readonly adds: readonly string[];
  readonly worksOn: readonly string[];
  readonly needs: readonly string[];
  readonly by: string;
  readonly licence: string;
  readonly hasScripts: boolean;
  /** The user has this version or a newer one in My templates already. */
  readonly inMyTemplates: boolean;
}

/** A word in its matching forms: folded, and folded then stemmed. */
interface Forms {
  readonly folded: string;
  readonly stemmed: string;
}

/** The words of a text in their matching forms (ids split at `.`, `_` and `-`). */
function wordsOf(text: string): Forms[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')
    .map((word) => {
      const folded = fold(word);
      return { folded, stemmed: stem(folded) };
    });
}

/** Whether a word of the helper's is a word of the card, or begins one (three letters or more). */
function wordMatches(asked: Forms, word: Forms): boolean {
  if (asked.folded === word.folded || asked.stemmed === word.stemmed) return true;
  return (
    asked.stemmed.length >= 3 &&
    (word.folded.startsWith(asked.folded) || word.folded.startsWith(asked.stemmed))
  );
}

/** The words of a card the helper's words are matched against. */
function cardWords(card: TemplateCatalogueCard, adds: readonly string[]): Forms[] {
  return [...templateCardTexts(card), ...adds].flatMap(wordsOf);
}

/**
 * The listed templates that match `words`, best first: each word of the helper's (less the
 * generic ones) found in a card's title, sentence, category, maker, id or what it adds counts
 * one; a card with none is left out. With no telling word, every offered template, newest first.
 */
export function matchTemplates(
  view: TemplateCatalogueView,
  kept: readonly { id: string; version: string }[],
  words: string,
): FindTemplateItem[] {
  if (!view.open || view.index === null) return [];
  const scored: { item: FindTemplateItem; score: number; date: string }[] = [];
  const asked = wordsOf(words).filter(
    (word) => !isStopWord(word.folded) && !GENERIC.has(word.folded) && !GENERIC.has(word.stemmed),
  );
  for (const card of templateCards(view.index, kept)) {
    const version = card.offered;
    if (version === null) continue;
    const lines = templateCardLines(listedManifest(card.template, version));
    const have = cardWords(card, lines.adds);
    const score = asked.filter((word) => have.some((one) => wordMatches(word, one))).length;
    if (asked.length > 0 && score === 0) continue;
    scored.push({
      score,
      date: version.date,
      item: {
        id: card.template.id,
        title: lines.title,
        sentence: lines.description,
        category: card.template.category,
        version: version.version,
        adds: lines.adds,
        worksOn: lines.worksOn,
        needs: lines.needs,
        by: lines.by,
        licence: lines.licence,
        hasScripts: lines.hasScripts,
        inMyTemplates: card.state === 'kept',
      },
    });
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.date === b.date ? a.item.title.localeCompare(b.item.title) : a.date < b.date ? 1 : -1),
    )
    .map((entry) => entry.item);
}

/**
 * The tool's answer (the executor's handler): the kept index read with no request, the matches
 * paged by `page`. With no reader or the catalogue not open, no template and the sentence why.
 *
 * @param given - The executor's reader; `undefined` for the window's `msm.templates`.
 */
export async function findTemplate(
  input: FindTemplateInput,
  given: TemplateToolReader | null | undefined,
  page: <T>(items: readonly T[], cursor: string | undefined) => { items: T[]; nextCursor?: string },
): Promise<{ value: object }> {
  const reader =
    given !== undefined
      ? given
      : ((globalThis as { msm?: { templates?: TemplateToolReader } }).msm?.templates ?? null);
  if (reader === null)
    return { value: { open: false, message: FIND_TEMPLATE_NOT_OPEN, items: [] } };
  const view = await reader.catalogue({ refresh: 'never' });
  if (!view.open) return { value: { open: false, message: FIND_TEMPLATE_NOT_OPEN, items: [] } };
  const kept = (await reader.list?.().catch(() => [])) ?? [];
  const items = matchTemplates(view, kept, input.words);
  return {
    value: {
      open: true,
      ...(view.message === null ? {} : { message: view.message }),
      ...(view.index === null || view.index.templates.length === 0
        ? { message: view.message ?? TEMPLATE_CATALOGUE_WORDS.empty }
        : {}),
      where: FIND_TEMPLATE_WHERE,
      ...page(items, input.cursor),
    },
  };
}
