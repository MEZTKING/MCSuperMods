/**
 * The re-check of listed templates (ADR 0161 D9; B1457), beside the plugins' (B1455): every
 * listed template's newest version that is not recalled added to an empty project and lowered on
 * the targets it names, as `check` does, by the tools of MCSuperMods' newest published release
 * (the workflow checks that release's tag out), and the outcome written as one mark a template into
 * `templates/checked.json`, which the index build folds into the version's optional `checked`
 * field, so the mark is signed with the index and Get more can say "Does not work with
 * MCSuperMods <version> yet".
 *
 * A template is data: nothing it holds is run.
 *
 * @packageDocumentation
 */

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { canonicalJson } from '../plugins/format.ts';
import { lowerTemplate, type ProjectChecker } from './check.ts';
import {
  readTemplateChecked,
  readTemplatePackage,
  type TemplateCheckedFile,
  type TemplateCheckedLine,
} from './format.ts';
import {
  jsonOf,
  newestFirst,
  packagePath,
  type RepoFiles,
  readTemplateCatalogue,
  TEMPLATE_CHECKED_PATH,
} from './index.ts';

/** What the re-check found for one template. */
export interface TemplateRecheckResult {
  id: string;
  version: string;
  works: boolean;
  /** Why it does not work, in words. */
  problems: string[];
}

/** Options of {@link recheckTemplates}. */
export interface TemplateRecheckOptions {
  /** The repository's `templates/` files. */
  files: RepoFiles;
  /** The MCSuperMods version the tools are from. */
  msm: string;
  /** How a template is lowered (default {@link lowerTemplate}). */
  lower?: ProjectChecker;
}

/**
 * Re-checks every listed template's newest version that is not recalled.
 *
 * @returns The marks for `templates/checked.json`, by id, and each result.
 */
export async function recheckTemplates(
  options: TemplateRecheckOptions,
): Promise<{ checked: TemplateCheckedFile; results: TemplateRecheckResult[] }> {
  const lower = options.lower ?? lowerTemplate;
  const catalogue = readTemplateCatalogue(options.files);
  const recalled = new Set(catalogue.recalled.recalled.map((line) => `${line.id}@${line.version}`));
  const results: TemplateRecheckResult[] = [];
  const lines: TemplateCheckedLine[] = [];
  for (const entry of catalogue.entries) {
    if (recalled.has(`${entry.id}@*`)) continue;
    const version = newestFirst(entry.versions).find(
      (one) => !recalled.has(`${entry.id}@${one.version}`),
    );
    if (version === undefined) continue;
    const problems: string[] = [];
    const bytes = options.files.get(packagePath(entry.id, version.version));
    if (bytes === undefined) problems.push(`${packagePath(entry.id, version.version)} is missing.`);
    else {
      try {
        const project = await lower(readTemplatePackage(bytes));
        problems.push(...project.errors);
        if (project.unknownKinds.length > 0) {
          problems.push(`Kinds MCSuperMods does not know: ${project.unknownKinds.join(', ')}.`);
        }
        if (project.targets.length === 0) {
          problems.push('None of the Minecraft versions it names is one this MCSuperMods knows.');
        }
        for (const target of project.targets) {
          for (const error of target.errors) problems.push(`On ${target.target}: ${error}`);
        }
      } catch (error) {
        problems.push((error as Error).message);
      }
    }
    const works = problems.length === 0;
    results.push({ id: entry.id, version: version.version, works, problems });
    lines.push({ id: entry.id, version: version.version, msm: options.msm, works });
  }
  lines.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { checked: { formatVersion: 1, checked: lines }, results };
}

/**
 * Writes `templates/checked.json` when its bytes change.
 *
 * @returns Whether it was written.
 */
export async function writeTemplateChecked(
  root: string,
  checked: TemplateCheckedFile,
): Promise<boolean> {
  const path = join(root, TEMPLATE_CHECKED_PATH);
  const text = canonicalJson(checked);
  const current = await readFile(path, 'utf8').catch(() => null);
  if (current === text) return false;
  await writeFile(path, text);
  return true;
}

/**
 * Checks `templates/checked.json` before it is committed: its format, and every line names a
 * listed version.
 *
 * @returns The problems in words; empty when it may be committed.
 */
export function checkTemplateCheckedFile(files: RepoFiles): string[] {
  const bytes = files.get(TEMPLATE_CHECKED_PATH);
  if (bytes === undefined) return [`There is no ${TEMPLATE_CHECKED_PATH}.`];
  let checked: TemplateCheckedFile;
  try {
    checked = readTemplateChecked(jsonOf(TEMPLATE_CHECKED_PATH, bytes));
  } catch (error) {
    return [(error as Error).message];
  }
  let listed: Set<string>;
  try {
    listed = new Set(
      readTemplateCatalogue(files).entries.flatMap((entry) =>
        entry.versions.map((version) => `${entry.id}@${version.version}`),
      ),
    );
  } catch (error) {
    return [(error as Error).message];
  }
  return checked.checked
    .filter((line) => !listed.has(`${line.id}@${line.version}`))
    .map(
      (line) => `${TEMPLATE_CHECKED_PATH} marks ${line.id} ${line.version}, which is not listed.`,
    );
}

/** The run's summary, Markdown. */
export function templateRecheckSummary(
  msm: string,
  results: readonly TemplateRecheckResult[],
): string {
  const lines = [`# Template re-check against MCSuperMods ${msm}`, ''];
  if (results.length === 0) lines.push('No template is listed.');
  for (const result of results) {
    lines.push(
      `- **${result.id} ${result.version}**: ${result.works ? 'works.' : 'does not work yet.'}`,
    );
    for (const problem of result.problems) lines.push(`  - ${problem}`);
  }
  return `${lines.join('\n')}\n`;
}
