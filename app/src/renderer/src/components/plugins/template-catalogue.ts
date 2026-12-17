/**
 * What Get more's **Templates** works out from the catalogue's checked templates index (main's
 * `templates.ts`, B1456) and My templates (ADR 0161 D8; B1461): a card per listed template with
 * the version offered, kept in My templates, an update ready with what changed, a recalled
 * version's reason and the re-check's mark; the order and the filter's texts; every sentence the
 * tab says, in one place for search's words (B1463).
 *
 * Pure; imported only by lazy chunks. Apart from the plugins' model on purpose: that one reads
 * the app's plugin API check, which ties it to the whole window.
 *
 * @packageDocumentation
 */

import type {
  TemplateCatalogueVersion,
  TemplateIndex,
  TemplateIndexEntry,
  TemplateManifest,
  TemplateRecalledVersion,
} from '@msm/core/template';
import { bedrockLeftOutWords } from '../../templates/words';
import { compareVersions } from './catalogue-versions';

export { compareVersions, doesNotWorkWords } from './catalogue-versions';

/**
 * The community repository's issues, for a template card's report line (the same repository as
 * main's `CATALOGUE_REPOSITORY` in `plugin-catalogue-facts.ts`; a test keeps them equal).
 */
export const COMMUNITY_ISSUES = 'https://github.com/MEZTKING/MCSuperMods-Community/issues';

/** Every sentence of Get more's **Templates**, in one place for search's words (B1463). */
export const TEMPLATE_CATALOGUE_WORDS = Object.freeze({
  plugins: 'Plugins',
  templates: 'Templates',
  find: 'Find a template',
  order: 'Order',
  newest: 'Newest first',
  byName: 'By name',
  empty: 'The catalogue has no templates yet.',
  none: 'No template matches.',
  reading: 'Reading the catalogue…',
  notListed: 'The catalogue does not list this template.',
  kept: 'In My templates',
  update: 'Update ready',
  recalled: 'Turned off by MCSuperMods',
  seeIt: 'See it',
  allTemplates: 'All templates',
  getting: 'Getting the template…',
  seeItIntro: 'What it adds, drawn before anything is added to your mod.',
  keepIt: 'Keep it',
  addToMyMod: 'Add to my mod',
  name: 'Name',
  namePlaceholder: 'Ruby',
  add: 'Add',
  adding: 'Adding…',
  openModFirst: 'Open a mod first to add it; Keep it puts it in My templates for later.',
  keptNow: 'It is in My templates now.',
  keptAlready: 'This version is in My templates already.',
  nameQuestion: 'What should it be called in your mod?',
  talkAboutIt: 'Talk about it',
  report: 'Report a problem with it',
  versions: 'Versions and what changed',
  getIt: 'Get it',
});

/** "Turned off by MCSuperMods: <reason>" */
export const templateRecalledWords = (reason: string): string =>
  `${TEMPLATE_CATALOGUE_WORDS.recalled}: ${reason}`;

/** The maker and the date a version was listed. */
export const templateMadeWords = (author: string, date: string): string =>
  `Made by ${author}. Listed on ${date}.`;

/** The heading of what changed since the version kept. */
export const templateChangesWords = (from: string): string => `What changed since version ${from}`;

/** The search row's title of a listed template. */
export const getTemplateWords = (title: string): string => `Get: ${title}, a template`;

/**
 * Where a listed template stands: `add` (offered, not in My templates), `kept` (the newest
 * offered is in My templates), `update` (an older version is), `does-not-work` (the newest is
 * marked by the re-check and none is offered), `recalled` (every version is recalled).
 */
export type TemplateCardState = 'add' | 'kept' | 'update' | 'does-not-work' | 'recalled';

/** One template of Get more's **Templates**. */
export interface TemplateCatalogueCard {
  template: TemplateIndexEntry;
  /** The newest version offered, or `null`. */
  offered: TemplateCatalogueVersion | null;
  /** The newest version that is not recalled, offered or not. */
  newest: TemplateCatalogueVersion | null;
  /** The version the card describes: the one offered, else the newest, else the first. */
  shown: TemplateCatalogueVersion | null;
  /** The newest version in My templates, or `null`. */
  kept: string | null;
  state: TemplateCardState;
  /** The MCSuperMods version the newest version does not work with, or `null`. */
  notWorking: string | null;
  /** Why every version was turned off, for `recalled`; otherwise `null`. */
  recalledWhy: string | null;
}

/** The recall of a template's version, if the index lists one. */
export function templateRecallOf(
  index: TemplateIndex,
  id: string,
  version: string,
): TemplateRecalledVersion | undefined {
  return index.recalled.find(
    (line) => line.id === id && (line.version === '*' || line.version === version),
  );
}

const newestFirst = <T extends { version: string }>(versions: readonly T[]): T[] =>
  [...versions].sort((a, b) => compareVersions(b.version, a.version));

/**
 * The cards of the Templates tab, in the index's order.
 *
 * @param kept - My templates (main's list): an id in it at any version.
 */
export function templateCards(
  index: TemplateIndex,
  kept: readonly { id: string; version: string }[],
): TemplateCatalogueCard[] {
  return index.templates.map((template) => {
    const sorted = newestFirst(template.versions);
    const live = sorted.filter(
      (version) => templateRecallOf(index, template.id, version.version) === undefined,
    );
    const newest = live[0] ?? null;
    const offered = live.find((version) => version.checked?.works !== false) ?? null;
    const mine = newestFirst(kept.filter((entry) => entry.id === template.id))[0] ?? null;
    const notWorking =
      newest !== null && newest.checked?.works === false ? newest.checked.msm : null;
    let state: TemplateCardState;
    if (newest === null) state = 'recalled';
    else if (offered === null) state = 'does-not-work';
    else if (mine === null) state = 'add';
    else if (compareVersions(offered.version, mine.version) > 0) state = 'update';
    else state = 'kept';
    const first = sorted[0];
    const recalledWhy =
      state === 'recalled' && first !== undefined
        ? (templateRecallOf(index, template.id, first.version)?.reason ?? null)
        : null;
    return {
      template,
      offered,
      newest,
      shown: offered ?? newest ?? first ?? null,
      kept: mine?.version ?? null,
      state,
      notWorking,
      recalledWhy,
    };
  });
}

/** How the Templates tab orders its cards. */
export type TemplateOrder = 'newest' | 'name';

/** The cards newest first (by the date of the version shown, then by title) or by title. */
export function orderTemplateCards(
  cards: readonly TemplateCatalogueCard[],
  order: TemplateOrder,
): TemplateCatalogueCard[] {
  const byTitle = (a: TemplateCatalogueCard, b: TemplateCatalogueCard): number =>
    a.template.title.localeCompare(b.template.title) || a.template.id.localeCompare(b.template.id);
  return [...cards].sort((a, b) => {
    if (order === 'name') return byTitle(a, b);
    const da = a.shown?.date ?? '';
    const db = b.shown?.date ?? '';
    return da === db ? byTitle(a, b) : da < db ? 1 : -1;
  });
}

/** The texts the filter reads of a card. */
export function templateCardTexts(card: TemplateCatalogueCard): string[] {
  return [
    card.template.title,
    card.template.description,
    card.template.category,
    card.template.author,
    card.template.id,
  ];
}

/**
 * The template's manifest as its listed version describes it, so the card says what a kept
 * template's card says (`templates/use/card.ts`).
 */
export function listedManifest(
  template: TemplateIndexEntry,
  version: TemplateCatalogueVersion,
): TemplateManifest {
  return {
    formatVersion: 1,
    id: template.id,
    title: template.title,
    description: template.description,
    category: template.category,
    version: version.version,
    author: template.author,
    licence: version.licence,
    madeWith: version.madeWith,
    targets: [...version.targets],
    editions: [...version.editions],
    plugins: { ...version.plugins },
    elements: { ...version.elements },
    hasScripts: version.hasScripts,
  };
}

/**
 * A listed version's Bedrock line from the index's count (ADR 0163 D9; B1503): "On Bedrock,
 * <n> of its <m> things are left out.", or `null` when the index gives no count (an index made
 * before it, or a version no version with Bedrock facts could plan) or nothing is left out.
 */
export function listedBedrockWords(version: TemplateCatalogueVersion | null): string | null {
  const count = version?.bedrock;
  return count === undefined || count.leftOut === 0
    ? null
    : bedrockLeftOutWords(count.leftOut, count.total);
}

/** The listed versions after `from` up to and with `to`, newest first: their changelogs. */
export function templateChangesBetween(
  template: TemplateIndexEntry,
  from: string,
  to: string,
): TemplateCatalogueVersion[] {
  return newestFirst(
    template.versions.filter(
      (version) =>
        compareVersions(version.version, from) > 0 && compareVersions(version.version, to) <= 0,
    ),
  );
}
