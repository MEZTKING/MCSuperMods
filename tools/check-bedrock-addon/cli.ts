/**
 * The command line of `check-bedrock-addon`: arguments, the plain-words report and the exit code
 * (0 when everything checked passed, 1 when something failed or the library fell below its
 * floor, 2 for bad arguments).
 *
 * @packageDocumentation
 */

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { BedrockMarks } from '@msm/plugin-library/bedrock-marks';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { readAddon } from './addon.ts';
import type { Finding } from './checks.ts';
import { targetAddon } from './gather.ts';
import {
  type AddonCheck,
  checkAddon,
  checkLibrary,
  type Floor,
  type LibraryCheck,
  marksOf,
  readFloor,
  readMarks,
  writeMarks,
} from './run.ts';
import { checkSample } from './sample.ts';

/**
 * Every built-in target id that exports for Bedrock: an older target leaves Export for Bedrock out
 * (no `loadBedrockAddonFacts`, ADR 0158 D9), so it is not checked.
 */
export const ALL_TARGETS: readonly string[] = builtInTargets
  .filter((bundle) => bundle.target.loadBedrockAddonFacts !== undefined)
  .map((bundle) => bundle.target.id);

/** Parsed command-line arguments. */
export interface CliArgs {
  paths: string[];
  sample: boolean;
  library: boolean;
  targets: string[];
  json: boolean;
  writeFloor: boolean;
  /** Writes the **Works on Bedrock** marks measured (`--write-marks`, ADR 0160 D2). */
  writeMarks: boolean;
}

const USAGE =
  'Usage: node tools/check-bedrock-addon/index.ts [add-on files or folders...] [--sample] [--library] [--target <target id>|all] [--json] [--write-floor] [--write-marks]';

/**
 * Parses the arguments. With add-on paths and no `--target`, the add-on is checked against the
 * default target's facts; `--sample` and `--library` run on every built-in target unless
 * `--target` narrows them.
 *
 * @throws Error With the usage line for an unknown option, a missing value or nothing to check.
 */
export function parseArgs(argv: readonly string[]): CliArgs {
  const paths: string[] = [];
  const targets: string[] = [];
  let sample = false;
  let library = false;
  let json = false;
  let writeFloor = false;
  let writeMarks = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg === '--sample') sample = true;
    else if (arg === '--library') library = true;
    else if (arg === '--json') json = true;
    else if (arg === '--write-floor') writeFloor = true;
    else if (arg === '--write-marks') writeMarks = true;
    else if (arg === '--target' || arg.startsWith('--target=')) {
      if (arg === '--target') index += 1;
      const value = arg === '--target' ? argv[index] : arg.slice('--target='.length);
      if (value === undefined || value === '') throw new Error(`--target needs a value.\n${USAGE}`);
      for (const part of value.split(',')) {
        if (part === 'all') targets.push(...ALL_TARGETS);
        else if (ALL_TARGETS.includes(part)) targets.push(part);
        else
          throw new Error(`Unknown target ${part}; use one of ${ALL_TARGETS.join(', ')} or all.`);
      }
    } else if (arg.startsWith('--')) throw new Error(`Unknown option ${arg}.\n${USAGE}`);
    else paths.push(arg);
  }
  if (paths.length === 0 && !sample && !library) {
    throw new Error(`Name an add-on, or give --sample or --library.\n${USAGE}`);
  }
  if (writeFloor && !library) throw new Error(`--write-floor needs --library.\n${USAGE}`);
  if (writeMarks && !library) throw new Error(`--write-marks needs --library.\n${USAGE}`);
  const chosen = [...new Set(targets)];
  return {
    paths,
    sample,
    library,
    targets:
      chosen.length > 0
        ? chosen
        : paths.length > 0 && !sample && !library
          ? [defaultTargetId]
          : [...ALL_TARGETS],
    json,
    writeFloor,
    writeMarks,
  };
}

/** A finding in one line. */
export function formatFinding(finding: Finding): string {
  const where = [finding.pack, finding.path].filter((part) => part !== undefined).join(' ');
  return `${finding.check}: ${where === '' ? '' : `${where}: `}${finding.message}`;
}

function report(title: string, check: AddonCheck, lines: string[]): boolean {
  const ok = check.findings.length === 0;
  const counted = `${check.validated.package} files by @minecraft/bedrock-schemas, ${check.validated.msm} by MSM's own schemas`;
  lines.push(`${ok ? 'PASS' : 'FAIL'} ${title} (${counted})`);
  for (const finding of check.findings) lines.push(`  ${formatFinding(finding)}`);
  return ok;
}

/** Runs the tool; answers the exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }
  const lines: string[] = [];
  const out: Record<string, unknown> = {};
  let ok = true;
  for (const targetId of args.targets) {
    if (args.paths.length > 0) {
      const addon = await targetAddon(targetId);
      const read = await readAddon(
        args.paths.map((path) => resolve(path)),
        addon.facts,
      );
      const check = await checkAddon(read, targetId, addon.facts);
      ok = report(`${args.paths.join(', ')} on ${targetId}`, check, lines) && ok;
      out[`addon ${targetId}`] = check;
    }
    if (args.sample) {
      const check = await checkSample(targetId);
      ok = report(`the sample on ${targetId}`, check, lines) && ok;
      out[`sample ${targetId}`] = { findings: check.findings, validated: check.validated };
    }
  }
  if (args.library) {
    const floor = await readFloor();
    const next: Floor = { ...floor };
    const marks = await readMarks();
    const nextMarks: Record<string, BedrockMarks[string]> = { ...marks };
    for (const targetId of args.targets) {
      const library: LibraryCheck = await checkLibrary(targetId);
      const pinned = floor[targetId];
      const failed = library.entries.filter((entry) => entry.findings.length > 0);
      const below =
        pinned === undefined ||
        library.nothingLeftOut < pinned.nothingLeftOut ||
        library.whole < pinned.whole;
      const measured = marksOf(library);
      const marksDrift = !isDeepStrictEqual(measured, marks[targetId]);
      const passed =
        failed.length === 0 && (args.writeFloor || !below) && (args.writeMarks || !marksDrift);
      ok = passed && ok;
      lines.push(
        `${passed ? 'PASS' : 'FAIL'} the library on ${targetId}: ${library.entries.length} entries, ` +
          `${library.nothingLeftOut} with nothing left out (floor ${pinned?.nothingLeftOut ?? 'none'}), ` +
          `${library.whole} whole (floor ${pinned?.whole ?? 'none'}), ` +
          `${measured.withChanges.length} with changes beyond a name`,
      );
      if (marksDrift && !args.writeMarks) {
        lines.push(
          '  the Works on Bedrock marks differ from the library; write them with --library --write-marks',
        );
      }
      nextMarks[targetId] = measured;
      for (const entry of failed) {
        for (const finding of entry.findings)
          lines.push(`  ${entry.key}: ${formatFinding(finding)}`);
      }
      next[targetId] = { nothingLeftOut: library.nothingLeftOut, whole: library.whole };
      out[`library ${targetId}`] = {
        nothingLeftOut: library.nothingLeftOut,
        whole: library.whole,
        floor: pinned ?? null,
        marks: measured,
        marksDrift,
        failed: failed.map((entry) => ({ key: entry.key, findings: entry.findings })),
      };
    }
    if (args.writeFloor) {
      const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)));
      await writeFile(
        new URL('./floor.json', import.meta.url),
        `${JSON.stringify(sorted, null, 2)}\n`,
      );
      lines.push('floor.json written');
    }
    if (args.writeMarks) {
      await writeMarks(nextMarks);
      lines.push('packages/plugins/library/src/bedrock-marks.json written');
    }
  }
  if (args.json) console.log(JSON.stringify({ ok, ...out }, null, 2));
  else console.log(lines.join('\n'));
  return ok ? 0 : 1;
}
