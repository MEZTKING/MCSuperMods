/**
 * The intake of a template shared through the issue form **Share a template** (ADR 0161 D5 as
 * found, the plan's D-n; B1457). A pull request opened by the workflow's own token runs no checks
 * until a maintainer approves them, so the intake runs the whole check itself, on the issue event:
 *
 * 1. {@link attachmentLink} reads only the section under the upload field's label
 *    (`### The template file`) of the issue's body and takes the single link to a file attached
 *    on GitHub (`https://github.com/user-attachments/files/<n>/<name>.zip`); anything else is
 *    refused in words.
 * 2. The workflow downloads it with `curl -L` under the 5 MB cap (`--max-filesize`) and hands the
 *    file and the address it ended at to {@link runIntake}, which refuses an address on a host
 *    not in {@link ATTACHMENT_HOSTS}.
 * 3. {@link runIntake} reads the package, refuses a licence on the form that differs from
 *    `template.json`'s (the file's counts), writes the files a pull request would add
 *    (`templates/<id>/<version>.msmtemplate`, `<version>.png` and `template-entry.json`), runs
 *    {@link checkTemplateChange} on them as the issue's author, and words the verdict for the
 *    issue. For **review** and **auto** the workflow pushes `template/<id>-<version>` and opens
 *    the pull request; for **auto** it also starts "Template check" on that branch.
 *
 * Nothing the issue or the template holds is run.
 *
 * @packageDocumentation
 */

import { TEMPLATE_LIMITS, type TemplateCatalogueEntry } from '@msm/core/template';
import { canonicalJson, isLogin, sameLogin } from '../plugins/format.ts';
import {
  checkTemplateChange,
  describeTemplate,
  type ProjectChecker,
  type TemplateCheckResult,
  TICK_SENTENCE,
  type Verdict,
} from './check.ts';
import {
  licenceOf,
  readTemplatePackage,
  SHARE_LABEL,
  TEMPLATE_INDEX_FILE,
  TEMPLATES_DIR,
} from './format.ts';
import {
  entryPath,
  newestFirst,
  packagePath,
  picturePath,
  type RepoFiles,
  readTemplateCatalogue,
} from './index.ts';

/** The issue form's labels (`.github/ISSUE_TEMPLATE/share-a-template.yml`), as `### <label>`. */
export const FORM_LABELS = Object.freeze({
  description: 'In one sentence',
  licence: 'Licence',
  upload: 'The template file',
  changes: 'What changed',
  own: 'Your pictures and sounds',
});

/** The issue form's field ids: the address MCSuperMods opens fills `description` and `licence`. */
export const FORM_IDS = Object.freeze({
  description: 'description',
  licence: 'licence',
  upload: 'template',
  changes: 'changes',
  own: 'own',
});

/** The only link the intake follows: a file attached to an issue on GitHub. */
export const ATTACHMENT_LINK =
  /^https:\/\/github\.com\/user-attachments\/files\/\d+\/[A-Za-z0-9._-]+\.zip$/;

/**
 * The hosts an attachment's download may end on after its redirects (verify at implementation:
 * GitHub's attachment storage is not documented by name; B1465 records the host it saw).
 */
export const ATTACHMENT_HOSTS: readonly string[] = Object.freeze([
  'github.com',
  'objects.githubusercontent.com',
  'private-user-images.githubusercontent.com',
]);

/** S3 buckets GitHub serves user attachments from (verify at implementation). */
const ATTACHMENT_BUCKET = /^github-production-user-asset-[a-z0-9]+\.s3\.amazonaws\.com$/;

/** What GitHub writes in a form's answer that was left empty. */
export const NO_RESPONSE = '_No response_';

/** The pull request body's line naming the maker, when the intake opened it. */
const AUTHOR_MARKER = /<!-- msm-template-author: ([A-Za-z0-9-]{1,39}) -->/;

/** The account a workflow's own pull requests are opened by. */
export const WORKFLOW_ACCOUNT = 'github-actions[bot]';

/** Why the intake could not read an issue event. */
export class IntakeError extends Error {
  /** @param message - What is wrong, in a sentence. */
  constructor(message: string) {
    super(message);
    this.name = 'IntakeError';
  }
}

/** The parts of an `issues` event the intake reads (GitHub's documented shape). */
export interface IssueEvent {
  action: string;
  issue: {
    number: number;
    title: string;
    body: string;
    created_at: string;
    html_url: string;
    user: { login: string; type: string };
    labels: { name: string }[];
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads an `issues` event's JSON (the file at `$GITHUB_EVENT_PATH`), keeping only what the intake
 * uses.
 *
 * @throws {@link IntakeError} when a field it needs is missing.
 */
export function readIssueEvent(value: unknown): IssueEvent {
  if (!isRecord(value) || !isRecord(value.issue)) {
    throw new IntakeError('The event is not an issue event.');
  }
  const issue = value.issue;
  const user = isRecord(issue.user) ? issue.user : {};
  const text = (field: unknown, name: string): string => {
    if (typeof field !== 'string') throw new IntakeError(`The issue event has no ${name}.`);
    return field;
  };
  if (typeof issue.number !== 'number' || !Number.isInteger(issue.number)) {
    throw new IntakeError('The issue event has no number.');
  }
  return {
    action: typeof value.action === 'string' ? value.action : '',
    issue: {
      number: issue.number,
      title: text(issue.title, 'title'),
      body: typeof issue.body === 'string' ? issue.body : '',
      created_at: text(issue.created_at, 'date'),
      html_url: text(issue.html_url, 'address'),
      user: {
        login: text(user.login, 'author'),
        type: typeof user.type === 'string' ? user.type : '',
      },
      labels: (Array.isArray(issue.labels) ? issue.labels : [])
        .filter(isRecord)
        .map((label) => ({ name: typeof label.name === 'string' ? label.name : '' })),
    },
  };
}

/**
 * A form issue's answers: each `### <label>` heading's text up to the next, trimmed; an answer
 * left empty (`_No response_`) is `''`.
 */
export function issueSections(body: string): Map<string, string> {
  const out = new Map<string, string>();
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  let label: string | null = null;
  let text: string[] = [];
  const close = (): void => {
    if (label === null) return;
    const value = text.join('\n').trim();
    if (!out.has(label)) out.set(label, value === NO_RESPONSE ? '' : value);
  };
  for (const line of lines) {
    const heading = /^###\s+(.+?)\s*$/.exec(line);
    if (heading !== null) {
      close();
      label = heading[1] ?? '';
      text = [];
    } else if (label !== null) text.push(line);
  }
  close();
  return out;
}

/**
 * The attachment's address under the upload field's label: the single link to a file attached
 * on GitHub, or the reason there is none.
 */
export function attachmentLink(body: string): { url: string } | { refusal: string } {
  const section = issueSections(body).get(FORM_LABELS.upload);
  if (section === undefined || section === '') {
    return {
      refusal: `The issue has no file under "${FORM_LABELS.upload}". Drag the file MCSuperMods just saved into the form and press Submit.`,
    };
  }
  const links = [...section.matchAll(/https?:\/\/[^\s)<>"\]]+/g)].map((match) => match[0]);
  const attached = [...new Set(links.filter((link) => ATTACHMENT_LINK.test(link)))];
  if (attached.length === 1 && links.every((link) => link === attached[0])) {
    return { url: attached[0] as string };
  }
  if (attached.length > 1) {
    return {
      refusal: `There is more than one file under "${FORM_LABELS.upload}"; share one template at a time.`,
    };
  }
  return {
    refusal: `The file under "${FORM_LABELS.upload}" must be a .zip attached to this issue on GitHub (dragged into the form), not a link to another site.`,
  };
}

/** Whether a download's final address is on a host attachments are served from. */
export function attachmentHostAllowed(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '')
    return false;
  return ATTACHMENT_HOSTS.includes(parsed.hostname) || ATTACHMENT_BUCKET.test(parsed.hostname);
}

/**
 * The maker of a pull request: its author, or, for one the intake opened with the workflow's
 * account, the account named in its body's marker (only the workflow can open a pull request as
 * that account, so the marker cannot be forged by a maker's own pull request).
 */
export function pullRequestAuthor(pr: unknown): { author: string; body: string } {
  if (!isRecord(pr) || !isRecord(pr.user) || typeof pr.user.login !== 'string') {
    throw new IntakeError('The pull request has no author.');
  }
  const body = typeof pr.body === 'string' ? pr.body : '';
  if (pr.user.login !== WORKFLOW_ACCOUNT) return { author: pr.user.login, body };
  const marker = AUTHOR_MARKER.exec(body);
  if (marker === null || !isLogin(marker[1] ?? '')) {
    throw new IntakeError('The workflow opened this pull request but its body names no maker.');
  }
  return { author: marker[1] as string, body };
}

/** What the intake decided and what the workflow does with it. */
export interface IntakeResult {
  verdict: Verdict;
  /** The words for the issue, Markdown. */
  comment: string;
  /** The files a pull request adds, by path (empty when refused). */
  files: Map<string, Uint8Array>;
  /** The template and version, when the file could be read. */
  id?: string;
  version?: string;
  /** The pull request's branch, title and body, for review and auto. */
  branch?: string;
  pullRequestTitle?: string;
  pullRequestBody?: string;
  /** The check, when it ran. */
  check: TemplateCheckResult | null;
}

/** Options of {@link runIntake}. */
export interface IntakeOptions {
  /** The issue event. */
  event: IssueEvent;
  /** The community repository's default branch, every file. */
  base: RepoFiles;
  /** The downloaded file, or `null` when the download failed. */
  package: Uint8Array | null;
  /** The address the download ended at after redirects (`curl -w '%{url_effective}'`). */
  finalUrl: string | null;
  /** How a template is lowered (default the real check). */
  lower?: ProjectChecker;
}

const refusal = (
  reasons: readonly string[],
  check: TemplateCheckResult | null = null,
): IntakeResult => ({
  verdict: 'refused',
  comment: commentText('refused', reasons, check),
  files: new Map(),
  check,
});

/** The words for the issue. */
function commentText(
  verdict: Verdict,
  reasons: readonly string[],
  check: TemplateCheckResult | null,
): string {
  const lines: string[] = [];
  if (verdict === 'refused') {
    lines.push('**MCSuperMods could not take this template.**', '');
    for (const reason of reasons) lines.push(`- ${reason}`);
    lines.push(
      '',
      'Fix what is listed, save the template again in MCSuperMods, and edit this issue with the new file (or open a new one).',
    );
  } else if (verdict === 'review') {
    lines.push(
      '**Thank you: your template waits for a maintainer.** The checks found nothing wrong; a maintainer looks at it because:',
      '',
    );
    for (const reason of reasons) lines.push(`- ${reason}`);
    lines.push('', 'It goes into the catalogue once they merge its pull request.');
  } else {
    lines.push(
      '**Thank you: your template goes in by itself** once its check is green. Get more shows it within a day.',
    );
  }
  if (check !== null) {
    lines.push(
      '',
      '<details><summary>What the check found</summary>',
      '',
      check.summary,
      '</details>',
    );
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

const encoder = new TextEncoder();

/**
 * Runs the intake of one issue: the link, the download's address, the file, the licence, the
 * files of the pull request, the whole check and the words for the issue.
 */
export async function runIntake(options: IntakeOptions): Promise<IntakeResult> {
  const { issue } = options.event;
  if (!issue.labels.some((label) => label.name === SHARE_LABEL)) {
    return refusal([`This issue was not made with the form "Share a template".`]);
  }
  if (issue.user.type === 'Bot') return refusal(['A template is shared by a person, not an app.']);
  const link = attachmentLink(issue.body);
  if ('refusal' in link) return refusal([link.refusal]);
  if (options.package === null) {
    return refusal([
      `The file at ${link.url} could not be downloaded, or is larger than ${TEMPLATE_LIMITS.packageBytes / (1024 * 1024)} MB.`,
    ]);
  }
  if (options.finalUrl !== null && !attachmentHostAllowed(options.finalUrl)) {
    return refusal([
      `The download of ${link.url} ended on ${options.finalUrl}, which is not where GitHub keeps attached files.`,
    ]);
  }
  const sections = issueSections(issue.body);
  const formLicence = licenceOf(sections.get(FORM_LABELS.licence) ?? '');
  if (formLicence === null) {
    return refusal([
      `The licence on the form must be CC-BY-4.0, CC0-1.0 or MIT; it is "${sections.get(FORM_LABELS.licence) ?? ''}".`,
    ]);
  }
  let described: ReturnType<typeof describeTemplate>;
  try {
    readTemplatePackage(options.package);
    described = describeTemplate(options.package, {
      changelog: 'First version.',
      date: issue.created_at.slice(0, 10),
    });
  } catch (error) {
    return refusal([(error as Error).message]);
  }
  const { manifest, picture } = described;
  if (formLicence !== manifest.licence) {
    return refusal([
      `The licence on the form is ${formLicence}, but the template file says ${manifest.licence}. The template file's licence is the one that counts: share it again with the same licence on the form.`,
    ]);
  }
  let before: TemplateCatalogueEntry | null;
  try {
    before =
      readTemplateCatalogue(options.base).entries.find((entry) => entry.id === manifest.id) ?? null;
  } catch (error) {
    return refusal([
      `The catalogue cannot be read just now (${(error as Error).message}); a maintainer has to fix it first.`,
    ]);
  }
  const changes = (sections.get(FORM_LABELS.changes) ?? '')
    .slice(0, TEMPLATE_LIMITS.changelog)
    .trim();
  const version = {
    ...described.version,
    changelog: changes !== '' ? changes : before === null ? 'First version.' : 'A new version.',
  };
  const entry: TemplateCatalogueEntry = {
    formatVersion: 1,
    id: manifest.id,
    title: manifest.title,
    description: manifest.description,
    category: manifest.category,
    author: manifest.author,
    owner: before?.owner ?? issue.user.login,
    versions: newestFirst([
      ...(before?.versions ?? []).filter((one) => one.version !== version.version),
      version,
    ]),
  };
  const talk = before?.talk ?? issue.html_url;
  if (/^https:\/\//.test(talk)) entry.talk = talk;
  const files = new Map<string, Uint8Array>([
    [entryPath(manifest.id), encoder.encode(canonicalJson(entry))],
    [packagePath(manifest.id, manifest.version), options.package],
    [picturePath(manifest.id, manifest.version), picture],
  ]);
  const head = new Map(options.base);
  for (const [path, bytes] of files) head.set(path, bytes);
  const check = await checkTemplateChange({
    base: options.base,
    head,
    author: issue.user.login,
    body: issue.body,
    ...(options.lower === undefined ? {} : { lower: options.lower }),
  });
  const result: IntakeResult = {
    verdict: check.verdict,
    comment: '',
    files: new Map(),
    id: manifest.id,
    version: manifest.version,
    check,
  };
  if (check.verdict === 'refused') {
    result.comment = commentText(
      'refused',
      check.findings.filter((f) => f.severity === 'error').map((f) => f.message),
      check,
    );
    return result;
  }
  result.comment = commentText(
    check.verdict,
    check.findings.filter((f) => f.severity === 'review').map((f) => f.message),
    check,
  );
  result.files = files;
  result.branch = `template/${manifest.id}-${manifest.version}`;
  result.pullRequestTitle = `Template: ${manifest.title} ${manifest.version}`;
  result.pullRequestBody = [
    `${before === null ? 'A new template' : 'A new version'} shared in #${issue.number}${sameLogin(entry.owner, issue.user.login) ? '' : ` for ${entry.owner}`}. Closes #${issue.number}.`,
    '',
    `- [x] ${TICK_SENTENCE}`,
    '',
    `Ticked by the maker in #${issue.number}. Opened by "Template intake"; leave ${TEMPLATES_DIR}/${TEMPLATE_INDEX_FILE} alone.`,
    '',
    `<!-- msm-template-author: ${issue.user.login} -->`,
    '',
    check.summary,
  ].join('\n');
  return result;
}
