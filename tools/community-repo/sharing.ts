/**
 * The community repository never holds a mod whose brought-in files may not be shared freely
 * (ADR 0151 D13; B1253): a project whose source record (`settings['msm.source']`, one record or a
 * list) names a licence whose family is not `open` or `public-domain` is refused, with the source,
 * its author and the licence named. A project with no record passes.
 *
 * @packageDocumentation
 */

import { licenceFamily } from '@msm/interop';

/** The setting that holds a brought-in mod's source records (`bring-in/source-record.ts`). */
export const SOURCE_SETTING = 'msm.source';

type Obj = Record<string, unknown>;
const isObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/**
 * Why the project may not go to the community repository, one sentence a source, or an empty
 * list when it may.
 *
 * @param folder - The project's folder, named in each sentence.
 * @param settings - The project's settings from `msm.project.json`.
 */
export function sharingRefusals(folder: string, settings: unknown): string[] {
  const value = isObject(settings) ? settings[SOURCE_SETTING] : undefined;
  if (value === undefined) return [];
  const entries = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (const entry of entries) {
    if (!isObject(entry)) {
      out.push(`${folder} holds a source record that cannot be read, so its licence is unknown.`);
      continue;
    }
    const licence = isObject(entry.licence) ? entry.licence : {};
    const id = text(licence.id);
    const family = licenceFamily(id);
    if (family === 'open' || family === 'public-domain') continue;
    const name = text(entry.name) ?? 'a pack or mod';
    const authors = Array.isArray(entry.authors)
      ? entry.authors.filter((author): author is string => text(author) !== undefined)
      : [];
    const by = authors.length === 0 ? '' : ` by ${authors.join(', ')}`;
    const said = text(licence.name) ?? id ?? 'no licence found';
    out.push(
      `${folder} holds files from ${name}${by} (${said}), whose licence does not let them be shared freely; the community repository takes only open or public domain files.`,
    );
  }
  return out;
}
