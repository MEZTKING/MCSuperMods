/**
 * The checks run together: an add-on read from disk, or a project exported by the real exporter
 * and checked (twice built, so the bytes must match), the sample on every built-in target, and
 * the library with its floor.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { type BedrockAddonResult, build } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts } from '@msm/plugin-api';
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
    entries.push({ key: entry.key, fit: fitOf(check.result), findings: check.findings });
  }
  return {
    targetId,
    entries,
    nothingLeftOut: entries.filter((entry) => entry.fit === 'whole' || entry.fit === 'changes')
      .length,
    whole: entries.filter((entry) => entry.fit === 'whole').length,
  };
}

/** The floor pinned a target (`floor.json`): a drop below it fails. */
export interface Floor {
  [targetId: string]: { nothingLeftOut: number; whole: number };
}

/** The pinned floor. */
export async function readFloor(): Promise<Floor> {
  return JSON.parse(await readFile(new URL('./floor.json', import.meta.url), 'utf8')) as Floor;
}
