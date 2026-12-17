/**
 * **Save as a template…** (ADR 0161 D4, D7; B1459): the dialog's fields and their checks, and
 * the save itself, pure, with the session's and main's answers injected. The save gathers the
 * chosen things with the ticks the user left on (`../gather.ts`), reads their pictures and
 * sounds, decides **Works on** from Export for Bedrock's plan (`../editions.ts`), writes the
 * placeholders and checks the result on each of the mod's versions (`../check.ts`), and hands
 * the package's entries to main (`templates:save`, B1456), which keeps it in My templates.
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Json, Project } from '@msm/core';
import { TEMPLATE_LICENCES, TEMPLATE_LIMITS, type TemplateLicence } from '@msm/core/template';
import type { TemplateListItem } from '../../../../shared/templates';
import { displayNameOf } from '../../session/plain-problems';
import { gatherTemplate, refKey } from '../gather';

/** The categories the dialog offers (the card's and the catalogue's words). */
export const TEMPLATE_CATEGORIES = Object.freeze([
  'Blocks',
  'Items',
  'Tools and armour',
  'Food',
  'Plants',
  'Mobs',
  'World',
  'Recipes and loot',
  'Games',
  'Sounds and music',
  'Other',
] as const);

/** Each licence in words (ADR 0161 D7): its name and what it lets others do. */
export const LICENCE_WORDS: Readonly<Record<TemplateLicence, { name: string; sentence: string }>> =
  Object.freeze({
    'CC-BY-4.0': {
      name: 'CC BY 4.0',
      sentence: 'Anyone may use it in their mods, crediting you.',
    },
    'CC0-1.0': { name: 'CC0', sentence: 'Anyone may use it, with no credit needed.' },
    MIT: {
      name: 'MIT',
      sentence: 'Anyone may use it, keeping your name and the licence with it.',
    },
  });

/** The licences in the dialog's order, CC BY 4.0 first (the default). */
export const LICENCE_ORDER: readonly TemplateLicence[] = TEMPLATE_LICENCES;

/** Every sentence of the Save dialog (search's words, B1463). */
export const SAVE_TEMPLATE_WORDS = Object.freeze({
  title: 'Save as a template',
  intro:
    'A template keeps these things, with the pictures and sounds they use, so you can add them to any mod. It goes to My templates on this computer.',
  own: "The pictures and sounds are my own, not Minecraft's",
  ownMissing: "Tick that the pictures and sounds are your own, not Minecraft's.",
  titleMissing: 'Give the template a title.',
  descriptionMissing: 'Say in one sentence what the template is.',
  authorMissing: 'Say who made it.',
  needed: 'Things it uses',
  gathered: 'What goes in the template',
  files: 'Pictures and sounds',
  noFiles: 'No pictures or sounds.',
  checking: 'Checking the template on each of your mod’s versions…',
  refused: 'The template was not saved:',
  noStore: 'Templates cannot be kept in this window.',
  save: 'Save',
  close: 'Close',
});

/** Too long a field, in words. */
export const tooLongWords = (field: string, most: number): string =>
  `The ${field} can be at most ${most} characters.`;

/** The sentence after a save. */
export const savedWords = (title: string, version: string): string =>
  `${title} ${version} is in My templates.`;

/** The dialog's own fields (the manifest's id and version are made from them). */
export interface SaveTemplateForm {
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly licence: TemplateLicence;
  readonly author: string;
  /** "The pictures and sounds are my own, not Minecraft's". */
  readonly own: boolean;
}

/** Lower-case letters, digits, `_` and `-`, at most 40 (one half of a template's id). */
export function templateSlug(text: string, fallback = 'template'): string {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 40)
    .replace(/[_-]+$/, '');
  return slug === '' ? fallback : slug;
}

/** The template's id: `<author>.<title>` in lower case. */
export const templateIdOf = (form: Pick<SaveTemplateForm, 'author' | 'title'>): string =>
  `${templateSlug(form.author, 'maker')}.${templateSlug(form.title)}`;

/** `1.0.0`, or the patch after the newest version of the same id in My templates. */
export function nextTemplateVersion(kept: readonly TemplateListItem[], id: string): string {
  let newest: [number, number, number] | null = null;
  for (const item of kept) {
    if (item.id !== id) continue;
    const parts = /^(\d+)\.(\d+)\.(\d+)/.exec(item.version);
    if (parts === null) continue;
    const version: [number, number, number] = [
      Number(parts[1]),
      Number(parts[2]),
      Number(parts[3]),
    ];
    if (newest === null || compare(version, newest) > 0) newest = version;
  }
  return newest === null ? '1.0.0' : `${newest[0]}.${newest[1]}.${newest[2] + 1}`;
}

const compare = (a: readonly number[], b: readonly number[]): number =>
  (a[0] ?? 0) - (b[0] ?? 0) || (a[1] ?? 0) - (b[1] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0);

/** The template's base name: the last part of the first chosen thing's id (`ruby_ore`). */
export const baseNameOf = (chosen: readonly ElementRef[]): string =>
  (chosen[0]?.id ?? '').split(/[:/]/).pop() ?? '';

/** The namespace the placeholders stand for: the first chosen thing's. */
export const namespaceOf = (chosen: readonly ElementRef[]): string => {
  const id = chosen[0]?.id ?? '';
  return id.slice(0, Math.max(0, id.indexOf(':')));
};

/** The mod's first maker (`msm:mod`'s `authors`), for the dialog's first **Made by**. */
export function modAuthor(project: Project): string {
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'msm:mod') continue;
      const authors = (element.data as { authors?: Json } | null)?.authors;
      const first = Array.isArray(authors)
        ? authors.find((each) => typeof each === 'string')
        : null;
      if (typeof first === 'string' && first.trim() !== '') return first.trim();
    }
  }
  return '';
}

/** The first fields: the first thing's name as the title, CC BY 4.0, the mod's maker. */
export function firstForm(project: Project, chosen: readonly Element[]): SaveTemplateForm {
  return {
    title:
      chosen.length === 1
        ? displayNameOf(chosen[0] as Element).slice(0, TEMPLATE_LIMITS.title)
        : '',
    description: '',
    category: categoryOf(chosen[0]?.kind ?? ''),
    licence: 'CC-BY-4.0',
    author: modAuthor(project),
    own: false,
  };
}

/** A first category from the first thing's kind. */
export function categoryOf(kind: string): string {
  if (kind === 'msm:block') return 'Blocks';
  if (kind === 'msm:item') return 'Items';
  if (kind === 'msm:entity' || kind.endsWith('_variant')) return 'Mobs';
  if (kind.includes('worldgen') || kind.includes('dimension')) return 'World';
  if (kind === 'minecraft:recipe' || kind === 'minecraft:loot_table') return 'Recipes and loot';
  if (kind === 'msm:game' || kind === 'msm:rules') return 'Games';
  if (kind === 'minecraft:jukebox_song' || kind === 'minecraft:sounds') return 'Sounds and music';
  return 'Other';
}

/** The fields' problems in words, in the dialog's order; empty when it may be saved. */
export function formProblems(form: SaveTemplateForm): string[] {
  const out: string[] = [];
  const title = form.title.trim();
  const description = form.description.trim();
  const author = form.author.trim();
  if (title === '') out.push(SAVE_TEMPLATE_WORDS.titleMissing);
  else if (title.length > TEMPLATE_LIMITS.title)
    out.push(tooLongWords('title', TEMPLATE_LIMITS.title));
  if (description === '') out.push(SAVE_TEMPLATE_WORDS.descriptionMissing);
  else if (description.length > TEMPLATE_LIMITS.description) {
    out.push(tooLongWords('sentence', TEMPLATE_LIMITS.description));
  }
  if (author === '') out.push(SAVE_TEMPLATE_WORDS.authorMissing);
  else if (author.length > TEMPLATE_LIMITS.author) {
    out.push(tooLongWords('maker’s name', TEMPLATE_LIMITS.author));
  }
  if (!form.own) out.push(SAVE_TEMPLATE_WORDS.ownMissing);
  return out;
}

/** The ticks of the dialog's first state: every offer that starts ticked, followed through. */
export function firstTicks(project: Project, chosen: readonly ElementRef[]): Set<string> {
  const ticked = new Set<string>();
  for (;;) {
    const more = gatherTemplate(project, chosen, ticked).offers.filter((offer) => offer.ticked);
    if (more.length === 0) return ticked;
    for (const offer of more) ticked.add(refKey(offer.element));
  }
}
