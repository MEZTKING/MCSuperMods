/**
 * The checks run together: an add-on read from disk, or a project exported by the real exporter
 * and checked (twice built, so the bytes must match), the sample on every built-in target, and
 * the library with its floor.
 *
 * @packageDocumentation
 */

import { readFile, writeFile } from 'node:fs/promises';
import { type BedrockAddonResult, build } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import type { BedrockMarks, TargetBedrockMarks } from '@msm/plugin-library/bedrock-marks';
import { type Addon, addonFromFiles } from './addon.ts';
import { type CheckContext, type Finding, structuralChecks } from './checks.ts';
import { type GatheredProject, gather, type ProjectContent, targetAddon } from './gather.ts';
import { type EntryFit, fitOf, libraryEntries } from './library.ts';
import { loadSchemas, type Pack, type SchemaSource } from './schemas.ts';

/** What checking one add-on found. */
export interface AddonCheck {
  findings: Finding[];
  /** How many files each source of schemas validated. */
  validated: Record<SchemaSource, number>;
}

/** Runs the structural checks and the schema check over an add-on. */
export async function checkAddon(
  addon: Addon,
  targetId: string,
  facts: BedrockAddonFacts,
  context: CheckContext = {},
): Promise<AddonCheck> {
  const findings = structuralChecks(addon, facts, context);
  const schemas = await loadSchemas(targetId);
  const validated: Record<SchemaSource, number> = { package: 0, msm: 0 };
  const decoder = new TextDecoder();
  for (const pack of ['behaviour', 'resources'] as const satisfies readonly Pack[]) {
    for (const [path, bytes] of addon.packs[pack] ?? []) {
      if (path.endsWith(facts.paths.extensions.lang)) {
        const result = schemas.validateLang(decoder.decode(bytes));
        validated.msm++;
        for (const error of result.errors)
          findings.push({ check: 'schema', pack, path, message: error });
        continue;
      }
      if (!path.endsWith('.json')) continue;
      let json: unknown;
      try {
        json = JSON.parse(decoder.decode(bytes));
      } catch {
        continue; // The json check names it.
      }
      const result = schemas.validateJson(pack, path, json);
      if (result.choice !== undefined) validated[result.choice.source]++;
      const by =
        result.choice === undefined
          ? ''
          : ` (${result.choice.source === 'msm' ? "MSM's" : "the package's"} ${result.choice.schema})`;
      for (const error of result.errors) {
        findings.push({ check: 'schema', pack, path, message: `${error}${by}` });
      }
    }
  }
  return { findings, validated };
}

/** A project exported and checked on one target. */
export interface ExportCheck extends AddonCheck {
  targetId: string;
  result: BedrockAddonResult;
  gathered: GatheredProject;
}

/** Exports a project with the real exporter on a target (twice) and checks the add-on. */
export async function exportAndCheck(
  project: ProjectContent,
  targetId: string,
  options: { msmVersion?: string } = {},
): Promise<ExportCheck> {
  const addon = await targetAddon(targetId);
  const gathered = await gather(project, addon, { ...options, output: 'mcaddon' });
  const result = build(gathered.input);
  const again = build((await gather(project, addon, { ...options, output: 'mcaddon' })).input);
  const read = addonFromFiles(result.files, addon.facts);
  const check = await checkAddon(read, targetId, addon.facts, {
    origins: result.origins,
    elements: project.elements.map((element) => ({ id: element.id, kind: element.kind })),
    assets: new Set(project.assets.map((asset) => asset.path)),
  });
  const same =
    result.files.length === again.files.length &&
    result.files.every((file, i) => {
      const other = again.files[i];
      return (
        other !== undefined &&
        other.path === file.path &&
        Buffer.compare(file.bytes, other.bytes) === 0
      );
    });
  if (!same)
    check.findings.push({
      check: 'determinism',
      message: 'two exports of the same project differ',
    });
  for (const problem of result.problems) {
    if (problem.severity === 'error') {
      check.findings.push({ check: 'origin', message: `the export reported: ${problem.message}` });
    }
  }
  return { ...check, targetId, result, gathered };
}

/** One library entry's export on one target. */
export interface LibraryEntryCheck {
  key: string;
  fit: EntryFit;
  /**
   * For an entry that goes with changes: whether every change is a name (Bedrock's identifier
   * rule on `/`, `-` and `.`, the parts with `section: 'name'`), which a Bedrock project's names
   * avoid (ADR 0160 D2 as found).
   */
  namesOnly: boolean;
  findings: Finding[];
}

/** The library on one target: each entry's fit and findings, and the floor's two counts. */
export interface LibraryCheck {
  targetId: string;
  entries: LibraryEntryCheck[];
  /** Entries that export with nothing left out (whole, or with changes). */
  nothingLeftOut: number;
  /** Entries that export with nothing changed and nothing left out. */
  whole: number;
}

/** Exports and checks every library entry on a target. */
export async function checkLibrary(targetId: string): Promise<LibraryCheck> {
  const addon = await targetAddon(targetId);
  const entries: LibraryEntryCheck[] = [];
  for (const entry of await libraryEntries(addon)) {
    const check = await exportAndCheck(entry.project, targetId);
    const fit = fitOf(check.result);
    entries.push({
      key: entry.key,
      fit,
      namesOnly: fit === 'changes' && namesOnly(check.result),
      findings: check.findings,
    });
  }
  return {
    targetId,
    entries,
    nothingLeftOut: entries.filter((entry) => entry.fit === 'whole' || entry.fit === 'changes')
      .length,
    whole: entries.filter((entry) => entry.fit === 'whole').length,
  };
}

/**
 * Whether every change an export names is the element's name: each left-out line carries
 * `section: 'name'` and no element is left out.
 */
export function namesOnly(result: BedrockAddonResult): boolean {
  return (
    result.plan.elements.every((element) => element.status !== 'left-out') &&
    result.plan.leftOut.every((line) => line.section === 'name')
  );
}

/**
 * The **Works on Bedrock** marks of one target (ADR 0160 D2, B1435): the entries with nothing left
 * out, split into those with no change beyond a name and those with changes beyond a name. Keys
 * sorted.
 */
export function marksOf(library: LibraryCheck): TargetBedrockMarks {
  const keys = (keep: (entry: LibraryEntryCheck) => boolean): string[] =>
    library.entries
      .filter(keep)
      .map((entry) => entry.key)
      .sort();
  return {
    works: keys((entry) => entry.fit === 'whole' || (entry.fit === 'changes' && entry.namesOnly)),
    withChanges: keys((entry) => entry.fit === 'changes' && !entry.namesOnly),
  };
}

/** Where the marks live: the library reads them as data. */
export const MARKS_FILE = new URL(
  '../../packages/plugins/library/src/bedrock-marks.json',
  import.meta.url,
);

/** The marks as the library has them. */
export async function readMarks(): Promise<BedrockMarks> {
  return JSON.parse(await readFile(MARKS_FILE, 'utf8')) as BedrockMarks;
}

/** Writes the marks, targets sorted, two-space JSON. */
export async function writeMarks(marks: BedrockMarks): Promise<void> {
  const sorted = Object.fromEntries(Object.entries(marks).sort(([a], [b]) => (a < b ? -1 : 1)));
  await writeFile(MARKS_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** The floor pinned a target (`floor.json`): a drop below it fails. */
export interface Floor {
  [targetId: string]: { nothingLeftOut: number; whole: number };
}

/** The pinned floor. */
export async function readFloor(): Promise<Floor> {
  return JSON.parse(await readFile(new URL('./floor.json', import.meta.url), 'utf8')) as Floor;
}
