/**
 * The command line of the catalogue's tools (README.md):
 *
 * - `index --repo <dir> [--check]`: writes `plugins/index.json`, or checks it is up to date.
 * - `sign --repo <dir>`: signs it with the key in the environment variable
 *   `MSM_CATALOGUE_SIGNING_KEY`, writing `plugins/index.json.sig`.
 * - `verify --repo <dir> [--public-key <base64>]`: the index is up to date and signed by the key.
 * - `check --base <dir> --head <dir> --author <login> [--download] [--summary <file>]
 *   [--json <file>] [--github-output <file>]`: reviews a pull request.
 * - `describe <package> --url <url> --date <YYYY-MM-DD> --changelog <text>`: prints a package's
 *   version entry for `plugin.json`.
 * - `public-key`: prints the public key of the key in `MSM_CATALOGUE_SIGNING_KEY`.
 * - `recheck-release --out <dir> [--github-output <file>]`: downloads the newest MCSuperMods
 *   release's plugin kit and plugin API tarballs into `<dir>` (no token).
 * - `recheck --repo <dir> --kit <folder> --msm <version> [--summary <file>]`: runs every listed
 *   plugin's newest version in the installed kit and writes `plugins/checked.json`.
 * - `checked --repo <dir>`: checks `plugins/checked.json` before it is committed.
 *
 * @packageDocumentation
 */

import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkPullRequest, describePackage, type Fetcher } from './check.ts';
import { canonicalJson } from './format.ts';
import { readRepository, writeIndex } from './index.ts';
import {
  checkCheckedFile,
  downloadRelease,
  findRelease,
  loadKit,
  type ReleaseFetcher,
  recheckCatalogue,
  recheckSummary,
  writeChecked,
} from './recheck.ts';
import { publicKeyOf, SIGNING_KEY_SECRET, signRepository, verifyRepository } from './sign.ts';

const USAGE = `Usage: node tools/community-repo/plugins/cli.ts <command>
  index --repo <dir> [--check]
  sign --repo <dir>                 (key in ${SIGNING_KEY_SECRET})
  verify --repo <dir> [--public-key <base64>]
  check --base <dir> --head <dir> --author <login> [--download] [--summary <file>] [--json <file>] [--github-output <file>]
  describe <package> --url <url> --date <YYYY-MM-DD> --changelog <text>
  public-key                        (key in ${SIGNING_KEY_SECRET})
  recheck-release --out <dir> [--github-output <file>]
  recheck --repo <dir> --kit <folder> --msm <version> [--summary <file>]
  checked --repo <dir>`;

/** Options and plain arguments; a flag without a value is `true`. */
function parse(args: readonly string[]): { flags: Map<string, string | true>; rest: string[] } {
  const flags = new Map<string, string | true>();
  const rest: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? '';
    if (!arg.startsWith('--')) {
      rest.push(arg);
      continue;
    }
    const next = args[i + 1];
    if (next === undefined || next.startsWith('--')) flags.set(arg.slice(2), true);
    else {
      flags.set(arg.slice(2), next);
      i += 1;
    }
  }
  return { flags, rest };
}

function text(flags: Map<string, string | true>, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === 'string' ? value : undefined;
}

function signingKey(): string {
  const key = process.env[SIGNING_KEY_SECRET];
  if (key === undefined || key.trim() === '') {
    throw new Error(`Set ${SIGNING_KEY_SECRET} to the catalogue's private key (PEM).`);
  }
  return key;
}

/** What the commands fetch with; tests answer from fixtures. */
export interface CommandSeams {
  /** Downloads packages (default the global `fetch`). */
  fetcher?: Fetcher;
  /** Reads the release and its tarballs (default the global `fetch`). */
  releaseFetcher?: ReleaseFetcher;
}

/**
 * Runs one command.
 *
 * @returns The exit code: 0 done, 1 refused or out of date, 2 a wrong command line.
 */
export async function main(args: readonly string[], seams: CommandSeams = {}): Promise<number> {
  const [command, ...restArgs] = args;
  const { flags, rest } = parse(restArgs);
  const repo = text(flags, 'repo');
  try {
    switch (command) {
      case 'index': {
        if (repo === undefined) break;
        const check = flags.has('check');
        const result = await writeIndex(resolve(repo), { check });
        if (check && !result.upToDate) {
          console.error('plugins/index.json is out of date; run the index command.');
          return 1;
        }
        console.log(
          `${result.upToDate ? 'Up to date' : 'Written'}: plugins/index.json (${result.plugins} plugin(s)).`,
        );
        return 0;
      }
      case 'sign': {
        if (repo === undefined) break;
        await signRepository(resolve(repo), signingKey());
        console.log('Signed: plugins/index.json.sig.');
        return 0;
      }
      case 'verify': {
        if (repo === undefined) break;
        const publicKey = text(flags, 'public-key');
        const verdict = await verifyRepository(
          resolve(repo),
          publicKey === undefined ? {} : { publicKey },
        );
        for (const problem of verdict.problems) console.error(problem);
        if (verdict.ok) console.log('The index is up to date and signed by the catalogue’s key.');
        return verdict.ok ? 0 : 1;
      }
      case 'public-key': {
        console.log(publicKeyOf(signingKey()));
        return 0;
      }
      case 'describe': {
        const file = rest[0];
        const url = text(flags, 'url');
        const date = text(flags, 'date') ?? new Date().toISOString().slice(0, 10);
        const changelog = text(flags, 'changelog');
        if (file === undefined || url === undefined || changelog === undefined) break;
        const bytes = new Uint8Array(await readFile(resolve(file)));
        process.stdout.write(canonicalJson(await describePackage(bytes, { url, changelog, date })));
        return 0;
      }
      case 'check': {
        const base = text(flags, 'base');
        const head = text(flags, 'head');
        const author = text(flags, 'author');
        if (base === undefined || head === undefined || author === undefined) break;
        const result = await checkPullRequest({
          base: await readRepository(resolve(base)),
          head: await readRepository(resolve(head)),
          author,
          fetcher: flags.has('download') ? (url, init) => fetch(url, init) : null,
        });
        const summary = text(flags, 'summary');
        if (summary !== undefined) await writeFile(summary, result.summary);
        else process.stdout.write(result.summary);
        const json = text(flags, 'json');
        if (json !== undefined) {
          const { summary: _summary, ...rest } = result;
          await writeFile(json, canonicalJson(rest));
        }
        const output = text(flags, 'github-output');
        if (output !== undefined) await appendFile(output, `verdict=${result.verdict}\n`);
        console.error(`Verdict: ${result.verdict}.`);
        return result.verdict === 'refused' ? 1 : 0;
      }
      case 'recheck-release': {
        const out = text(flags, 'out');
        if (out === undefined) break;
        const fetcher = seams.releaseFetcher ?? ((url, init) => fetch(url, init));
        const release = await findRelease(fetcher);
        const files = await downloadRelease(release, fetcher, resolve(out));
        const output = text(flags, 'github-output');
        if (output !== undefined) await appendFile(output, `msm=${release.msm}\n`);
        console.log(`MCSuperMods ${release.msm}: ${files.api}, ${files.kit}.`);
        return 0;
      }
      case 'recheck': {
        const kit = text(flags, 'kit');
        const msm = text(flags, 'msm');
        if (repo === undefined || kit === undefined || msm === undefined) break;
        const root = resolve(repo);
        const { checked, results } = await recheckCatalogue({
          files: await readRepository(root, 'plugins'),
          kit: await loadKit(resolve(kit)),
          msm,
          fetcher: seams.fetcher ?? ((url, init) => fetch(url, init)),
        });
        const changed = await writeChecked(root, checked);
        const summary = recheckSummary(msm, results);
        const file = text(flags, 'summary');
        if (file !== undefined) await writeFile(file, summary);
        else process.stdout.write(summary);
        console.log(`${changed ? 'Written' : 'Up to date'}: plugins/checked.json.`);
        return 0;
      }
      case 'checked': {
        if (repo === undefined) break;
        const problems = checkCheckedFile(await readRepository(resolve(repo), 'plugins'));
        for (const problem of problems) console.error(problem);
        if (problems.length === 0) console.log('plugins/checked.json may be committed.');
        return problems.length === 0 ? 0 : 1;
      }
      default:
        break;
    }
  } catch (error) {
    console.error((error as Error).message);
    return 1;
  }
  console.error(USAGE);
  return 2;
}
