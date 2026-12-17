/**
 * The command line of the template catalogue's tools (README.md), in the plugins' style:
 *
 * - `index --repo <dir> [--check]`: writes `templates/index.json`, or checks it is up to date.
 * - `sign --repo <dir>`: signs it with the key in `MSM_CATALOGUE_SIGNING_KEY` (the plugins' key),
 *   writing `templates/index.json.sig`.
 * - `verify --repo <dir> [--public-key <base64>]`: the index is up to date and signed by the key
 *   in `plugins/catalogue-key.pub`.
 * - `check --base <dir> --head <dir> (--author <login> [--body <file>] | --pr <pr.json>)
 *   [--files-only] [--summary <file>] [--json <file>] [--github-output <file>]`: checks a change.
 * - `describe <package> --changelog <text> [--date <YYYY-MM-DD>] [--picture <file>]`: prints a
 *   version's entry for `template-entry.json` and writes its picture.
 * - `recall --repo <dir> --id <id> --version <version|*> --reason <text> [--date <YYYY-MM-DD>]
 *   [--note <url>]`: adds a recall to `templates/recalled.json`.
 * - `intake-link --event <file> [--github-output <file>]`: the attachment's address of an issue.
 * - `intake --event <file> --repo <dir> --out <dir> [--package <file>] [--final-url <url>]
 *   [--github-output <file>]`: the whole intake of an issue.
 * - `recheck --repo <dir> --msm <version> [--summary <file>]`: writes `templates/checked.json`.
 * - `checked --repo <dir>`: checks `templates/checked.json` before it is committed.
 *
 * Exit codes: 0 done, 1 refused or out of date, 2 a wrong command line.
 *
 * @packageDocumentation
 */

import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  MSM_VERSION_PATTERN,
  readTemplateRecalled,
  type TemplateRecalledVersion,
} from '@msm/core/template';
import { canonicalJson, isDate } from '../plugins/format.ts';
import { publicKeyOf } from '../plugins/sign.ts';
import { checkTemplateChange, describeTemplate, type ProjectChecker } from './check.ts';
import { TEMPLATES_DIR } from './format.ts';
import {
  readRepository,
  readTemplateCatalogue,
  TEMPLATE_RECALLED_PATH,
  type TemplateBedrockCounter,
  writeTemplateIndex,
} from './index.ts';
import {
  attachmentLink,
  type IntakeResult,
  pullRequestAuthor,
  readIssueEvent,
  runIntake,
} from './intake.ts';
import {
  checkTemplateCheckedFile,
  recheckTemplates,
  templateRecheckSummary,
  writeTemplateChecked,
} from './recheck.ts';
import {
  SIGNING_KEY_SECRET,
  signTemplateRepository,
  TEMPLATE_SIGNATURE_PATH,
  verifyTemplateRepository,
} from './sign.ts';

const USAGE = `Usage: node tools/community-repo/templates/cli.ts <command>
  index --repo <dir> [--check]
  sign --repo <dir>                 (key in ${SIGNING_KEY_SECRET})
  verify --repo <dir> [--public-key <base64>]
  check --base <dir> --head <dir> (--author <login> [--body <file>] | --pr <pr.json>) [--files-only] [--summary <file>] [--json <file>] [--github-output <file>]
  describe <package> --changelog <text> [--date <YYYY-MM-DD>] [--picture <file>]
  recall --repo <dir> --id <id> --version <version|*> --reason <text> [--date <YYYY-MM-DD>] [--note <url>]
  intake-link --event <file> [--github-output <file>]
  intake --event <file> --repo <dir> --out <dir> [--package <file>] [--final-url <url>] [--github-output <file>]
  recheck --repo <dir> --msm <version> [--summary <file>]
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

/** What the commands run with; tests pass a stub lowering and their own folder. */
export interface TemplateCommandSeams {
  /** How a template is lowered (default the real check). */
  lower?: ProjectChecker;
  /** How a version's Bedrock count is made for the index (default Export for Bedrock's plan). */
  bedrock?: TemplateBedrockCounter;
  /** The folder relative paths are read against (default the process's). */
  cwd?: string;
  /** Today, `YYYY-MM-DD` (default the clock). */
  today?: string;
}

async function readOptional(path: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(path));
  } catch {
    return null;
  }
}

/** Writes an intake's outputs: the comment, the pull request's body and the files it adds. */
async function writeIntake(out: string, result: IntakeResult): Promise<void> {
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'comment.md'), result.comment);
  if (result.pullRequestBody !== undefined) {
    await writeFile(join(out, 'pr.md'), result.pullRequestBody);
  }
  for (const [path, bytes] of result.files) {
    const file = join(out, 'files', path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
}

/**
 * Runs one command.
 *
 * @returns The exit code: 0 done, 1 refused or out of date, 2 a wrong command line.
 */
export async function main(
  args: readonly string[],
  seams: TemplateCommandSeams = {},
): Promise<number> {
  const at = (path: string): string => resolve(seams.cwd ?? process.cwd(), path);
  const [command, ...restArgs] = args;
  const { flags, rest } = parse(restArgs);
  const repo = text(flags, 'repo');
  const output = text(flags, 'github-output');
  const lower = seams.lower === undefined ? {} : { lower: seams.lower };
  const bedrock = seams.bedrock === undefined ? {} : { bedrock: seams.bedrock };
  try {
    switch (command) {
      case 'index': {
        if (repo === undefined) break;
        const check = flags.has('check');
        const result = await writeTemplateIndex(at(repo), { check, ...bedrock });
        if (check && !result.upToDate) {
          console.error(`${TEMPLATES_DIR}/index.json is out of date; run the index command.`);
          return 1;
        }
        console.log(
          `${result.upToDate ? 'Up to date' : 'Written'}: ${TEMPLATES_DIR}/index.json (${result.templates} template(s)).`,
        );
        return 0;
      }
      case 'sign': {
        if (repo === undefined) break;
        await signTemplateRepository(at(repo), signingKey(), bedrock);
        console.log(`Signed: ${TEMPLATE_SIGNATURE_PATH}.`);
        return 0;
      }
      case 'verify': {
        if (repo === undefined) break;
        const publicKey = text(flags, 'public-key');
        const verdict = await verifyTemplateRepository(
          at(repo),
          publicKey === undefined ? bedrock : { publicKey, ...bedrock },
        );
        for (const problem of verdict.problems) console.error(problem);
        if (verdict.ok) {
          console.log('The template index is up to date and signed by the catalogue’s key.');
        }
        return verdict.ok ? 0 : 1;
      }
      case 'public-key': {
        console.log(publicKeyOf(signingKey()));
        return 0;
      }
      case 'describe': {
        const file = rest[0];
        const changelog = text(flags, 'changelog');
        const date = text(flags, 'date') ?? seams.today ?? new Date().toISOString().slice(0, 10);
        if (file === undefined || changelog === undefined || !isDate(date)) break;
        const described = describeTemplate(new Uint8Array(await readFile(at(file))), {
          changelog,
          date,
        });
        const picture = text(flags, 'picture');
        if (picture !== undefined) await writeFile(at(picture), described.picture);
        process.stdout.write(canonicalJson(described.version));
        return 0;
      }
      case 'check': {
        const base = text(flags, 'base');
        const head = text(flags, 'head');
        const prFile = text(flags, 'pr');
        let author = text(flags, 'author');
        let body: string | null = null;
        if (prFile !== undefined) {
          const pr = pullRequestAuthor(JSON.parse(await readFile(at(prFile), 'utf8')));
          author = pr.author;
          body = pr.body;
        } else {
          const bodyFile = text(flags, 'body');
          if (bodyFile !== undefined) body = await readFile(at(bodyFile), 'utf8');
        }
        if (base === undefined || head === undefined || author === undefined) break;
        const result = await checkTemplateChange({
          base: await readRepository(at(base)),
          head: await readRepository(at(head)),
          author,
          body,
          filesOnly: flags.has('files-only'),
          ...lower,
        });
        const summary = text(flags, 'summary');
        if (summary !== undefined) await writeFile(at(summary), result.summary);
        else process.stdout.write(result.summary);
        const json = text(flags, 'json');
        if (json !== undefined) {
          const { summary: _summary, ...fields } = result;
          await writeFile(at(json), canonicalJson(fields));
        }
        if (output !== undefined) await appendFile(at(output), `verdict=${result.verdict}\n`);
        console.error(`Verdict: ${result.verdict}.`);
        return result.verdict === 'refused' ? 1 : 0;
      }
      case 'recall': {
        const id = text(flags, 'id');
        const version = text(flags, 'version');
        const reason = text(flags, 'reason');
        const date = text(flags, 'date') ?? seams.today ?? new Date().toISOString().slice(0, 10);
        const note = text(flags, 'note');
        if (
          repo === undefined ||
          id === undefined ||
          version === undefined ||
          reason === undefined
        ) {
          break;
        }
        const root = at(repo);
        const files = await readRepository(root, TEMPLATES_DIR);
        const catalogue = readTemplateCatalogue(files);
        const entry = catalogue.entries.find((one) => one.id === id);
        if (entry === undefined) throw new Error(`${id} is not listed.`);
        if (version !== '*' && !entry.versions.some((one) => one.version === version)) {
          throw new Error(`${id} ${version} is not listed.`);
        }
        const line: TemplateRecalledVersion = { date, id, reason, version };
        if (note !== undefined) line.note = note;
        const recalled = [...catalogue.recalled.recalled, line].sort(
          (a, b) =>
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) ||
            (a.version < b.version ? -1 : a.version > b.version ? 1 : 0),
        );
        const checked = readTemplateRecalled({ formatVersion: 1, recalled });
        await writeFile(join(root, TEMPLATE_RECALLED_PATH), canonicalJson(checked));
        console.log(`Recalled: ${id} ${version}. Commit ${TEMPLATE_RECALLED_PATH} and merge it.`);
        return 0;
      }
      case 'intake-link': {
        const event = text(flags, 'event');
        if (event === undefined) break;
        const issue = readIssueEvent(JSON.parse(await readFile(at(event), 'utf8')));
        const link = attachmentLink(issue.issue.body);
        const url = 'url' in link ? link.url : '';
        if (output !== undefined) await appendFile(at(output), `url=${url}\n`);
        if ('refusal' in link) console.error(link.refusal);
        else console.log(url);
        return 0;
      }
      case 'intake': {
        const event = text(flags, 'event');
        const out = text(flags, 'out');
        if (event === undefined || repo === undefined || out === undefined) break;
        const issue = readIssueEvent(JSON.parse(await readFile(at(event), 'utf8')));
        const pkgFile = text(flags, 'package');
        const finalUrl = text(flags, 'final-url');
        const result = await runIntake({
          event: issue,
          base: await readRepository(at(repo)),
          package: pkgFile === undefined ? null : await readOptional(at(pkgFile)),
          finalUrl: finalUrl === undefined || finalUrl === '' ? null : finalUrl,
          ...lower,
        });
        await writeIntake(at(out), result);
        if (output !== undefined) {
          const lines = [`verdict=${result.verdict}`];
          if (result.id !== undefined) lines.push(`id=${result.id}`);
          if (result.version !== undefined) lines.push(`version=${result.version}`);
          if (result.branch !== undefined) lines.push(`branch=${result.branch}`);
          if (result.pullRequestTitle !== undefined) lines.push(`title=${result.pullRequestTitle}`);
          await appendFile(at(output), `${lines.join('\n')}\n`);
        }
        console.error(`Verdict: ${result.verdict}.`);
        return result.verdict === 'refused' ? 1 : 0;
      }
      case 'recheck': {
        const msm = text(flags, 'msm');
        if (repo === undefined || msm === undefined || !MSM_VERSION_PATTERN.test(msm)) break;
        const root = at(repo);
        const { checked, results } = await recheckTemplates({
          files: await readRepository(root, TEMPLATES_DIR),
          msm,
          ...lower,
        });
        const changed = await writeTemplateChecked(root, checked);
        const summary = templateRecheckSummary(msm, results);
        const file = text(flags, 'summary');
        if (file !== undefined) await writeFile(at(file), summary);
        else process.stdout.write(summary);
        console.log(`${changed ? 'Written' : 'Up to date'}: ${TEMPLATES_DIR}/checked.json.`);
        return 0;
      }
      case 'checked': {
        if (repo === undefined) break;
        const problems = checkTemplateCheckedFile(await readRepository(at(repo), TEMPLATES_DIR));
        for (const problem of problems) console.error(problem);
        if (problems.length === 0) console.log(`${TEMPLATES_DIR}/checked.json may be committed.`);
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
