/**
 * Every sentence the screens that use My templates say (ADR 0161 D4, D5, D7; B1460): the Add
 * dialog's **My templates**, Settings > **Templates**, the card of **Open a template…** and
 * **Share it…**. In one place for search's words (B1463). Plain British English.
 *
 * @packageDocumentation
 */

import type { TemplateLicence } from '@msm/core/template';

/** Fixed words. */
export const USE_WORDS = Object.freeze({
  myTemplates: 'My templates',
  templates: 'Templates',
  openTemplate: 'Open a template…',
  notChecked: 'Not checked by MCSuperMods',
  checked: 'Checked by the catalogue',
  whatItAdds: 'What it adds',
  worksOn: 'Works on',
  needs: 'Needs',
  needsNothing: 'Nothing but MCSuperMods.',
  hasScripts: 'Has scripts',
  hasScriptsSentence: 'It has scripts, functions or rules: they run in your mod once you add it.',
  keepIt: 'Keep it',
  kept: 'It is in My templates now.',
  keptAlready: 'This version is in My templates already.',
  remove: 'Remove',
  saveAsFile: 'Save as a file…',
  shareIt: 'Share it…',
  shareSentence: 'Drag the file MCSuperMods just saved into the form and press Submit.',
  none: 'No templates yet. Save one with Save as a template… on any thing of your mod, or open a template file.',
  reading: 'Reading the template…',
  recalled: 'The catalogue turned this version off.',
  nameNeeded: 'Enter a name for it, for example "Ruby".',
});

/** A licence in words: what a maker of a mod may do with it (ADR 0161 D7). */
export const LICENCE_WORDS: Readonly<Record<TemplateLicence, string>> = Object.freeze({
  'CC-BY-4.0':
    'CC BY 4.0: use it in your mods and credit the maker (MCSuperMods writes the credit for you).',
  'CC0-1.0': 'CC0: use it as you like; no credit needed.',
  MIT: 'MIT: use it as you like; keep the maker’s name with it.',
});

/** The licence's words, or the licence's own name for one this copy does not know. */
export const licenceWords = (licence: string): string =>
  (LICENCE_WORDS as Record<string, string>)[licence] ?? licence;

/** The maker's line. */
export const byWords = (author: string): string => `Made by ${author}`;

/** The line under a template's title: its version and when it was kept. */
export const versionWords = (version: string): string => `Version ${version}`;

/** Where it was saved, after **Save as a file…**. */
export const savedAsWords = (path: string): string => `Saved as ${path}.`;

/** After **Share it…**: the file and the sentence. */
export const sharedWords = (path: string): string =>
  `Saved as ${path}. The form Share a template is open in your browser. ${USE_WORDS.shareSentence}`;

/** After adding one to the mod. */
export const addedWords = (title: string, count: number): string =>
  count === 1 ? `Added ${title}: 1 thing.` : `Added ${title}: ${count} things.`;

/** A plugin a template needs, in words. */
export const needsPluginWords = (id: string, range: string): string =>
  range === '*' || range === '' ? `The plugin ${id}` : `The plugin ${id} (${range})`;

/** The Minecraft versions a template was checked on, as words ("Minecraft 1.0, 1.1"). */
export const minecraftWords = (versions: readonly string[]): string =>
  versions.length === 0 ? '' : `Minecraft ${versions.join(', ')}`;
