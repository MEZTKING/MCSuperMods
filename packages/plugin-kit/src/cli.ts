/**
 * The `msm-plugin` command:
 *
 * ```text
 * msm-plugin build [project] [--entry src/index.ts] [--out dist]
 * msm-plugin check [folder] [--json] [--report <file>]
 * msm-plugin pack  [folder] [--out <folder>] [--json]
 * ```
 *
 * `check` and `pack` take the built plugin folder; given a project folder whose `dist/` holds a
 * `msm-plugin.json`, they use that `dist/` and scan the project's `src/` for the API members it
 * imports. Exit codes: 0 done (warnings may stand), 1 the check found an error or the build or
 * package failed, 2 the command was not understood.
 *
 * @packageDocumentation
 */

import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BuildError, buildPlugin } from './build.ts';
import { type CheckProblem, type CheckReport, checkPlugin } from './check.ts';
import { PackError, packPlugin } from './pack.ts';
import { MANIFEST_FILE } from './rules.ts';

/** The kit's version, printed by `--version`. */
export const KIT_VERSION = '0.1.0';

const USAGE = `msm-plugin ${KIT_VERSION}: build, check and pack an MCSuperMods plugin.

  msm-plugin build [project] [--entry src/index.ts] [--out dist]
  msm-plugin check [folder] [--json] [--report <file>]
  msm-plugin pack  [folder] [--out <folder>] [--json]

check and pack take the built plugin folder, or a project whose dist/ holds msm-plugin.json.
Exit codes: 0 done, 1 an error was found or a step failed, 2 the command was not understood.`;

/** Where to write: the command's output and its errors. */
export interface CliIo {
  out(text: string): void;
  err(text: string): void;
  /** The folder relative paths start from (default the process's). */
  cwd?: string;
}

const consoleIo: CliIo = {
  out: (text) => process.stdout.write(`${text}\n`),
  err: (text) => process.stderr.write(`${text}\n`),
};

interface Parsed {
  command: string | undefined;
  positional: string[];
  flags: Map<string, string | true>;
}

const VALUED = new Set(['--entry', '--out', '--report']);
const SWITCHES = new Set(['--json', '--help', '--version']);

function parse(argv: readonly string[]): Parsed | string {
  // A first word that is an option (`msm-plugin --version`) names no command.
  const [command, ...rest] = argv[0]?.startsWith('--') === true ? [undefined, ...argv] : argv;
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] as string;
    if (VALUED.has(arg)) {
      const value = rest[index + 1];
      if (value === undefined || value.startsWith('--')) return `${arg} needs a value.`;
      flags.set(arg, value);
      index += 1;
    } else if (SWITCHES.has(arg)) {
      flags.set(arg, true);
    } else if (arg.startsWith('--')) {
      return `Unknown option ${arg}.`;
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 1) return 'Give one folder.';
  return { command, positional, flags };
}

/** The plugin folder and the sources to scan for a folder given to `check` or `pack`. */
export function pluginFolders(folder: string): { folder: string; sources?: string } {
  const dist = join(folder, 'dist');
  if (existsSync(join(dist, MANIFEST_FILE))) {
    const sources = join(folder, 'src');
    return existsSync(sources) ? { folder: dist, sources } : { folder: dist };
  }
  return { folder };
}

/** A check report in plain lines. */
export function formatReport(report: CheckReport): string {
  const lines: string[] = [];
  const name =
    report.plugin === null
      ? report.folder
      : `${report.plugin.name} ${report.plugin.version} (${report.plugin.id})`;
  const where = (problem: CheckProblem) =>
    problem.file === undefined
      ? ''
      : ` [${problem.file}${problem.path === undefined || problem.path === '' ? '' : ` ${problem.path}`}]`;
  for (const problem of report.problems) {
    lines.push(
      `${problem.severity.padEnd(7)} ${problem.code}: ${problem.message}${where(problem)}`,
    );
  }
  const { error, warning, info } = report.counts;
  lines.push(
    report.ok
      ? `${name}: passed (${warning} warning(s), ${info} note(s)).`
      : `${name}: ${error} error(s), ${warning} warning(s), ${info} note(s).`,
  );
  return lines.join('\n');
}

/**
 * Runs the command with `argv` (without the node and script paths).
 *
 * @returns The exit code.
 */
export async function main(argv: readonly string[], io: CliIo = consoleIo): Promise<number> {
  const parsed = parse(argv);
  if (typeof parsed === 'string') {
    io.err(`${parsed}\n\n${USAGE}`);
    return 2;
  }
  if (parsed.flags.has('--version')) {
    io.out(KIT_VERSION);
    return 0;
  }
  if (parsed.command === undefined || parsed.flags.has('--help') || parsed.command === 'help') {
    io.out(USAGE);
    return parsed.command === undefined && !parsed.flags.has('--help') ? 2 : 0;
  }
  const cwd = io.cwd ?? process.cwd();
  const folder = resolve(cwd, parsed.positional[0] ?? '.');
  const json = parsed.flags.has('--json');
  const flag = (name: string): string | undefined => {
    const value = parsed.flags.get(name);
    return typeof value === 'string' ? value : undefined;
  };
  const allowed: Record<string, string[]> = {
    build: ['--entry', '--out'],
    check: ['--json', '--report'],
    pack: ['--out', '--json'],
  };
  const known = allowed[parsed.command];
  if (known === undefined) {
    io.err(`Unknown command ${parsed.command}.\n\n${USAGE}`);
    return 2;
  }
  const stray = [...parsed.flags.keys()].find((name) => !known.includes(name));
  if (stray !== undefined) {
    io.err(`${parsed.command} takes no ${stray}.\n\n${USAGE}`);
    return 2;
  }

  switch (parsed.command) {
    case 'build': {
      try {
        const entry = flag('--entry');
        const out = flag('--out');
        const result = await buildPlugin({
          root: folder,
          ...(entry === undefined ? {} : { entry }),
          ...(out === undefined ? {} : { out }),
        });
        io.out(`build: wrote ${result.out} (${result.files.join(', ')})`);
        return 0;
      } catch (error) {
        io.err(
          `build: ${error instanceof BuildError || error instanceof Error ? error.message : String(error)}`,
        );
        return 1;
      }
    }
    case 'check': {
      const report = checkPlugin(pluginFolders(folder));
      const text = `${JSON.stringify(report, null, 2)}\n`;
      const reportFile = flag('--report');
      if (reportFile !== undefined) writeFileSync(resolve(cwd, reportFile), text);
      io.out(json ? text.trimEnd() : formatReport(report));
      return report.ok ? 0 : 1;
    }
    case 'pack': {
      try {
        const result = packPlugin({
          ...pluginFolders(folder),
          out: resolve(cwd, flag('--out') ?? '.'),
        });
        if (json) {
          const { report, ...rest } = result;
          io.out(JSON.stringify({ ...rest, warnings: report.counts.warning }, null, 2));
        } else {
          for (const problem of result.report.problems) {
            if (problem.severity === 'warning')
              io.out(`warning ${problem.code}: ${problem.message}`);
          }
          io.out(
            `pack: wrote ${result.file} (${result.packedBytes} bytes, sha256 ${result.sha256})`,
          );
        }
        return 0;
      } catch (error) {
        if (error instanceof PackError && error.report !== null) io.err(formatReport(error.report));
        io.err(`pack: ${error instanceof Error ? error.message : String(error)}`);
        return 1;
      }
    }
  }
  return 2;
}
