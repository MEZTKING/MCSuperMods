/**
 * The template catalogue's check (ADR 0161 D6 as found; B1457): what a change to the community
 * repository's `templates/` folder does, whether its author may make it, and each new version's
 * package read under the template's limits, compared with its entry, and (unless `filesOnly`)
 * added to an empty project and lowered on each target it names through `tools/check-project`'s
 * session, with the same validators as a user's edit. It writes the summary a maintainer reads.
 *
 * Each finding is an `error` (refused), `review` (a maintainer merges it) or a `note`. The
 * verdict follows the worst: **refused**, **review** (every first template from a new maker,
 * any template with scripts, a package above 1 MB, anything a maintainer must look at) or
 * **auto** (a later template from a maker with an earlier merged one, without scripts, that
 * passes). Only the files decide `review`; the lowering only refuses or notes, so the merge job
 * (`filesOnly`) reaches the same verdict from the files once the full check has passed.
 *
 * A template is data: nothing here runs what it holds (scripts and functions are type-checked
 * and lowered as the app does, never run).
 *
 * @packageDocumentation
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  fromPlaceholders,
  readTemplateCatalogueEntry,
  TEMPLATE_REVIEW_BYTES,
  type TemplateCatalogueEntry,
  type TemplateCatalogueVersion,
  type TemplateEdition,
  TemplateFormatError as TemplateError,
  type TemplateManifest,
  type TemplatePackage,
} from '@msm/core/template';
import {
  canonicalJson,
  compareVersions,
  readIndex,
  readMaintainers,
  sameLogin,
} from '../plugins/format.ts';
import { textOf } from '../plugins/index.ts';
import {
  LICENCE_WORDS,
  readTemplateChecked,
  readTemplatePackage,
  sha256Hex,
  sizeWords,
  TEMPLATE_CHECKED_FILE,
  TEMPLATE_ENTRY_FILE,
  TEMPLATE_INDEX_FILE,
  TEMPLATE_INDEX_SIGNATURE_FILE,
  TEMPLATE_RECALLED_FILE,
  TEMPLATE_SCHEMA_FILES,
  TEMPLATES_DIR,
} from './format.ts';
import {
  entryPath,
  jsonOf,
  newestFirst,
  packagePath,
  type RepoFiles,
  readTemplateCatalogue,
  type TemplateCatalogue,
  templateOfPath,
  versionFileProblems,
} from './index.ts';

// ---- Results ----------------------------------------------------------------------------------

/** How much a finding matters. */
export type Severity = 'error' | 'review' | 'note';

/** What the change may do: be refused, wait for a maintainer, or merge by itself. */
export type Verdict = 'refused' | 'review' | 'auto';

/** One thing the check found. */
export interface Finding {
  severity: Severity;
  /** A `template.*` code (the README lists them). */
  code: string;
  /** What, in a sentence. */
  message: string;
  /** The template it is about. */
  template?: string;
  /** The version it is about. */
  version?: string;
}

/** How a template did on one target. */
export interface TargetResult {
  /** The target id. */
  target: string;
  /** Whether it was added and lowered without an error. */
  ok: boolean;
  /** The errors, in words. */
  errors: string[];
  /** How many warnings there were. */
  warnings: number;
}

/** What lowering a template on its targets found. */
export interface ProjectCheck {
  /** One result for each target this tool knows, in the manifest's order. */
  targets: TargetResult[];
  /** Targets the manifest names that this tool does not know. */
  unknownTargets: string[];
  /** Kinds no built-in plugin registers, when the template names no plugin. */
  unknownKinds: string[];
  /** Kinds no built-in plugin registers, when the template names plugins: not lowered here. */
  pluginKinds: string[];
  /** Errors before any target ran (the placeholders, the files), in words. */
  errors: string[];
}

/** One new version under review. */
export interface VersionReview {
  version: TemplateCatalogueVersion;
  /** The package's manifest, when it could be read. */
  manifest: TemplateManifest | null;
  /** The lowering on its targets, when it ran. */
  project: ProjectCheck | null;
}

/** One template the change touches. */
export interface TemplateReview {
  id: string;
  /** `new`, `update` (new versions), `listing` (only its words) or `removed`. */
  kind: 'new' | 'update' | 'listing' | 'removed';
  /** Its entry after the change (before it, when removed). */
  entry: TemplateCatalogueEntry | null;
  /** The listing's fields that changed. */
  listingChanges: string[];
  versions: VersionReview[];
}

/** The check of a change. */
export interface TemplateCheckResult {
  verdict: Verdict;
  findings: Finding[];
  templates: TemplateReview[];
  /** Whether each new version was lowered on its targets, or only the files were read. */
  projectChecked: boolean;
  /** The summary a maintainer reads, Markdown. */
  summary: string;
}

/** Lowers a template on the targets its manifest names (tests may answer from a stub). */
export type ProjectChecker = (pkg: TemplatePackage) => Promise<ProjectCheck>;

// ---- The maker's tick --------------------------------------------------------------------------

/** The sentence a maker ticks in the issue form or the pull request (ADR 0161 D6, D7). */
export const TICK_SENTENCE = "The pictures and sounds are my own, not Minecraft's";

/** Whether a Markdown body holds the tick, checked (`- [x] The pictures and sounds…`). */
export function hasTick(body: string | null): boolean {
  if (body === null) return false;
  const sentence = TICK_SENTENCE.replace(/[’']/g, "['’]").replace(/\s+/g, '\\s+');
  return new RegExp(`^\\s*[-*]\\s*\\[[xX]\\]\\s*${sentence}\\s*\\.?\\s*$`, 'm').test(body);
}

// ---- Lowering a template on its targets ---------------------------------------------------------

/** The namespace and name a template takes while it is checked. */
export const CHECK_NAMESPACE = 'community_check';
export const CHECK_NAME = 'sample';

const CREATED_AT = '2026-01-01T00:00:00.000Z';

/**
 * Adds a template to an empty project (as the mod `community_check`, the name `sample`) and
 * runs `tools/check-project`'s check on each target its manifest names that this tool knows,
 * each on a project made for that target: the app's own session, every validator, the resource
 * pack, the data pack and the Fabric mod jar.
 */
export async function lowerTemplate(pkg: TemplatePackage): Promise<ProjectCheck> {
  const result: ProjectCheck = {
    targets: [],
    unknownTargets: [],
    unknownKinds: [],
    pluginKinds: [],
    errors: [],
  };
  // Loaded here, not at the top: the index and signing commands need none of the app.
  const [{ ElementKindRegistry, elementFilePath, registerPlugin }, checkProjectModule, built] =
    await Promise.all([
      import('@msm/core'),
      import('../../check-project/check.ts'),
      import('../../../app/src/renderer/src/plugins/built-in.ts'),
    ]);
  const { ALL_TARGETS, checkProject } = checkProjectModule;
  let bundle: TemplatePackage['bundle'];
  try {
    bundle = fromPlaceholders(pkg.bundle, CHECK_NAMESPACE, CHECK_NAME);
  } catch (error) {
    result.errors.push((error as Error).message);
    return result;
  }
  const registry = new ElementKindRegistry();
  for (const plugin of built.builtInPlugins) registerPlugin(registry, plugin);
  const named = Object.keys(pkg.manifest.plugins).length > 0;
  const elements = bundle.elements.filter((element) => {
    if (registry.folderFor(element.kind) !== undefined) return true;
    const list = named ? result.pluginKinds : result.unknownKinds;
    if (!list.includes(element.kind)) list.push(element.kind);
    return false;
  });
  const known = pkg.manifest.targets.filter((id) => ALL_TARGETS.includes(id));
  result.unknownTargets = pkg.manifest.targets.filter((id) => !ALL_TARGETS.includes(id));
  const namespaces = [
    ...new Set([
      CHECK_NAMESPACE,
      ...elements.map((element) => element.id.split(':')[0] as string),
      ...bundle.assets.map((asset) => asset.namespace),
    ]),
  ].sort();
  const root = await mkdtemp(join(tmpdir(), 'msm-template-check-'));
  try {
    for (const target of known) {
      const folder = join(root, target);
      const files = new Map<string, Uint8Array>();
      const text = (value: unknown): Uint8Array => new TextEncoder().encode(canonicalJson(value));
      files.set(
        'msm.project.json',
        text({
          formatVersion: 1,
          name: 'Template check',
          namespaces,
          plugins: [],
          settings: {},
          targets: [target],
        }),
      );
      for (const element of elements) {
        const meta: Record<string, unknown> = { createdAt: CREATED_AT };
        if (element.notes !== undefined) meta.notes = element.notes;
        if (element.tags !== undefined) meta.tags = element.tags;
        const document = {
          data: element.data,
          formatVersion: 1,
          id: element.id,
          kind: element.kind,
          meta,
        };
        const path = elementFilePath(
          document as unknown as Parameters<typeof elementFilePath>[0],
          registry.folderFor(element.kind) as string,
        );
        files.set(path, text(document));
      }
      for (const asset of bundle.assets) {
        files.set(`assets/${asset.namespace}/${asset.path}`, asset.bytes);
      }
      for (const [path, bytes] of files) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), bytes);
      }
      const check = await checkProject(folder, { targets: [target] });
      const errors = check.fileProblems.map((problem) => `${problem.path}: ${problem.message}`);
      let warnings = 0;
      for (const one of check.targets) {
        for (const problem of one.errors) errors.push(`${problem.where}: ${problem.message}`);
        warnings += one.warnings.length;
      }
      result.targets.push({ target, ok: errors.length === 0, errors, warnings });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  return result;
}

// ---- Reviewing a change --------------------------------------------------------------------------

const same = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean =>
  a === b || (a !== undefined && b !== undefined && Buffer.compare(a, b) === 0);

/** The paths whose bytes differ between two trees, sorted. */
export function changedPaths(base: RepoFiles, head: RepoFiles): string[] {
  const paths = new Set<string>([...base.keys(), ...head.keys()]);
  return [...paths].filter((path) => !same(base.get(path), head.get(path))).sort();
}

/** Options of {@link checkTemplateChange}. */
export interface TemplateCheckOptions {
  /** The repository before the change (its base branch). */
  base: RepoFiles;
  /** The repository with the change. */
  head: RepoFiles;
  /** The GitHub account that made the change (the issue's author for the intake). */
  author: string;
  /** The pull request's or issue's text, where the maker's tick is; `null` when there is none. */
  body: string | null;
  /** Read the files only: no lowering (the merge job, after the full check has passed). */
  filesOnly?: boolean;
  /** How each new version is lowered (default {@link lowerTemplate}). */
  lower?: ProjectChecker;
}

const VERSION_FILE = /^(.+)\.(msmtemplate|png)$/;
const LISTING_FIELDS = ['title', 'description', 'category', 'author', 'talk'] as const;
const MANIFEST_FIELDS = [
  'madeWith',
  'targets',
  'editions',
  'plugins',
  'elements',
  'hasScripts',
  'licence',
] as const;

/** The author part of a template id: what comes before the dot. */
export const idAuthor = (id: string): string => id.split('.')[0] ?? id;

/**
 * Checks a change to the community repository's templates (a pull request, or the files the
 * intake would add).
 *
 * @returns The verdict, every finding, each template's review and the summary.
 */
export async function checkTemplateChange(
  options: TemplateCheckOptions,
): Promise<TemplateCheckResult> {
  const { base, head, author } = options;
  const lower = options.lower ?? lowerTemplate;
  const findings: Finding[] = [];
  const add = (
    severity: Severity,
    code: string,
    message: string,
    about: { template?: string; version?: string } = {},
  ): void => {
    findings.push({ severity, code, message, ...about });
  };

  let baseCatalogue: TemplateCatalogue;
  try {
    baseCatalogue = readTemplateCatalogue(base);
  } catch (error) {
    add(
      'error',
      'template.base-invalid',
      `The default branch's templates cannot be read (${(error as Error).message}); a maintainer fixes them first.`,
    );
    return finish(findings, [], !options.filesOnly);
  }
  const maintainersBytes = base.get('plugins/maintainers.json');
  let maintainers: string[] = [];
  if (maintainersBytes !== undefined) {
    try {
      maintainers = readMaintainers(
        'plugins/maintainers.json',
        textOf('plugins/maintainers.json', maintainersBytes),
      ).maintainers;
    } catch (error) {
      add('error', 'template.base-invalid', (error as Error).message);
    }
  }
  const isMaintainer = maintainers.some((login) => sameLogin(login, author));
  const baseEntries = new Map(baseCatalogue.entries.map((entry) => [entry.id, entry]));

  // ---- Which files changed, and may this author change them ----
  const touched = new Map<string, string[]>();
  for (const path of changedPaths(base, head)) {
    const parts = path.split('/');
    if (parts[0] !== TEMPLATES_DIR) {
      add(
        'review',
        'template.outside-templates',
        `${path} is outside ${TEMPLATES_DIR}/; a maintainer reviews it.`,
      );
      continue;
    }
    if (parts.length === 2) {
      const name = parts[1] ?? '';
      if (name === TEMPLATE_INDEX_FILE || name === TEMPLATE_INDEX_SIGNATURE_FILE) {
        add(
          'error',
          'template.index-by-hand',
          `${path} is written and signed only by the catalogue's workflow; leave it out.`,
        );
      } else if (
        name === TEMPLATE_RECALLED_FILE ||
        name === TEMPLATE_CHECKED_FILE ||
        TEMPLATE_SCHEMA_FILES.includes(name)
      ) {
        if (isMaintainer) {
          add('review', 'template.maintainers-only', `${path} changes; a maintainer reviews it.`);
          const bytes = head.get(path);
          if (bytes !== undefined && name === TEMPLATE_CHECKED_FILE) {
            try {
              readTemplateChecked(jsonOf(path, bytes), path);
            } catch (error) {
              add('error', 'template.entry-invalid', (error as Error).message);
            }
          }
        } else {
          add(
            'error',
            'template.maintainers-only',
            `${path} is changed only by a maintainer (${maintainers.join(', ') || 'none named'}).`,
          );
        }
      } else {
        add(
          'error',
          'template.file-not-allowed',
          `${path}: ${TEMPLATES_DIR}/ holds only the templates' folders and the catalogue's own files.`,
        );
      }
      continue;
    }
    const id = templateOfPath(path) ?? '';
    const name = parts[2] ?? '';
    if (parts.length !== 3 || (name !== TEMPLATE_ENTRY_FILE && !VERSION_FILE.test(name))) {
      add(
        'error',
        'template.file-not-allowed',
        `${path}: a template's folder holds only ${TEMPLATE_ENTRY_FILE}, <version>.msmtemplate and <version>.png.`,
        { template: id },
      );
      continue;
    }
    touched.set(id, [...(touched.get(id) ?? []), path]);
  }

  // The plugins the catalogue lists, for a template's Needs.
  const listedPlugins = new Set<string>();
  const pluginIndex = head.get('plugins/index.json');
  if (pluginIndex !== undefined) {
    try {
      for (const plugin of readIndex(
        'plugins/index.json',
        textOf('plugins/index.json', pluginIndex),
      ).plugins) {
        listedPlugins.add(plugin.id);
      }
    } catch (error) {
      add(
        'note',
        'template.plugins-unread',
        `plugins/index.json could not be read: ${(error as Error).message}`,
      );
    }
  }

  // ---- Each template ----
  const templates: TemplateReview[] = [];
  let newVersions = 0;
  for (const id of [...touched.keys()].sort()) {
    const path = entryPath(id);
    const before = baseEntries.get(id) ?? null;
    const headBytes = head.get(path);
    const about = { template: id };
    if (headBytes === undefined) {
      if (before === null) {
        add(
          'error',
          'template.file-not-allowed',
          `${id} has files but no ${TEMPLATE_ENTRY_FILE}.`,
          about,
        );
      } else if (sameLogin(before.owner, author) || isMaintainer) {
        add(
          'review',
          'template.removed',
          `${id} leaves the catalogue; people who have it keep it. A maintainer approves.`,
          about,
        );
        templates.push({ id, kind: 'removed', entry: before, listingChanges: [], versions: [] });
      } else {
        add(
          'error',
          'template.not-owner',
          `${id} belongs to ${before.owner}; ${author} cannot remove it.`,
          about,
        );
      }
      continue;
    }
    let after: TemplateCatalogueEntry;
    try {
      after = readTemplateCatalogueEntry(jsonOf(path, headBytes), path);
      if (after.id !== id) {
        throw new TemplateError(path, 'id', `is ${after.id}; its folder is ${id}`);
      }
    } catch (error) {
      add('error', 'template.entry-invalid', (error as Error).message, about);
      continue;
    }

    // Who owns it.
    const listingChanges: string[] = [];
    if (before === null) {
      const holder = baseCatalogue.entries.find(
        (other) => idAuthor(other.id) === idAuthor(id) && !sameLogin(other.owner, after.owner),
      );
      if (holder !== undefined) {
        add(
          'error',
          'template.id-taken',
          `Ids starting ${idAuthor(id)}. belong to ${holder.owner}, who listed ${holder.id} first; choose an id of your own.`,
          about,
        );
      }
      if (!sameLogin(after.owner, author)) {
        if (isMaintainer) {
          add(
            'review',
            'template.owner-other',
            `${author} adds ${id} for ${after.owner}; a maintainer approves.`,
            about,
          );
        } else {
          add(
            'error',
            'template.not-owner',
            `${id} names ${after.owner} as its owner, but ${author} shared it; the owner is the account that shares a template first.`,
            about,
          );
        }
      }
      if (!baseCatalogue.entries.some((other) => sameLogin(other.owner, after.owner))) {
        add(
          'review',
          'template.new-maker',
          `${id} is the first template from ${after.owner}; a maintainer looks at it.`,
          about,
        );
      }
    } else {
      if (!sameLogin(before.owner, author)) {
        if (isMaintainer) {
          add(
            'review',
            'template.maintainer-change',
            `${author} changes ${before.owner}'s ${id}; a maintainer approves.`,
            about,
          );
        } else {
          add(
            'error',
            'template.not-owner',
            `${id} belongs to ${before.owner}; ${author} cannot change it.`,
            about,
          );
        }
      }
      if (!sameLogin(before.owner, after.owner)) {
        add(
          isMaintainer ? 'review' : 'error',
          'template.owner-changed',
          `${id}'s owner would change from ${before.owner} to ${after.owner}; only a maintainer moves a template.`,
          about,
        );
      }
      for (const field of LISTING_FIELDS) {
        if ((before[field] ?? '') !== (after[field] ?? '')) listingChanges.push(field);
      }
      if (listingChanges.length > 0) {
        add(
          'review',
          'template.listing-changed',
          `${id}'s ${listingChanges.join(', ')} change; a maintainer approves.`,
          about,
        );
      }
      for (const old of before.versions) {
        const now = after.versions.find((version) => version.version === old.version);
        if (now === undefined) {
          add(
            'review',
            'template.version-removed',
            `${id} ${old.version} is taken out of the list; recall it instead unless a maintainer agrees.`,
            { ...about, version: old.version },
          );
        } else if (canonicalJson(old) !== canonicalJson(now)) {
          add(
            'error',
            'template.version-changed',
            `${id} ${old.version} is already listed; a listed version never changes. Add a new version instead.`,
            { ...about, version: old.version },
          );
        } else if (
          !same(base.get(packagePath(id, old.version)), head.get(packagePath(id, old.version))) ||
          !same(
            base.get(`${TEMPLATES_DIR}/${id}/${old.version}.png`),
            head.get(`${TEMPLATES_DIR}/${id}/${old.version}.png`),
          )
        ) {
          add(
            'error',
            'template.version-changed',
            `${id} ${old.version}'s files change; a listed version never changes. Add a new version instead.`,
            { ...about, version: old.version },
          );
        }
      }
    }

    // Files beside the entry that no version names.
    const named = new Set(after.versions.map((version) => version.version));
    for (const file of touched.get(id) ?? []) {
      const match = VERSION_FILE.exec(file.split('/')[2] ?? '');
      if (match !== null && !named.has(match[1] ?? '') && head.has(file)) {
        add(
          'error',
          'template.file-not-allowed',
          `${file} belongs to no version ${TEMPLATE_ENTRY_FILE} lists.`,
          about,
        );
      }
    }

    // The new versions.
    const listed = new Set((before?.versions ?? []).map((version) => version.version));
    const fresh = newestFirst(after.versions.filter((version) => !listed.has(version.version)));
    const newest = before === null ? null : (newestFirst(before.versions)[0] ?? null);
    const reviews: VersionReview[] = [];
    const newestAfter = newestFirst(after.versions)[0];
    for (const version of fresh) {
      newVersions += 1;
      const vabout = { ...about, version: version.version };
      if (newest !== null && compareVersions(version.version, newest.version) <= 0) {
        add(
          'error',
          'template.version-order',
          `${id} ${version.version} is not newer than ${newest.version}, the newest listed.`,
          vabout,
        );
      }
      reviews.push(
        await reviewVersion({
          head,
          entry: after,
          version,
          isNewest: newestAfter?.version === version.version,
          listedPlugins,
          filesOnly: options.filesOnly === true,
          lower,
          add: (severity, code, message) => add(severity, code, message, vabout),
        }),
      );
    }
    const kind: TemplateReview['kind'] =
      before === null ? 'new' : fresh.length > 0 ? 'update' : 'listing';
    templates.push({ id, kind, entry: after, listingChanges, versions: reviews });
  }

  if (newVersions > 0 && !hasTick(options.body)) {
    add(
      'error',
      'template.no-tick',
      `The maker has not ticked "${TICK_SENTENCE}". A template may hold only pictures and sounds its maker made.`,
    );
  }
  return finish(findings, templates, !options.filesOnly);
}

interface VersionInput {
  head: RepoFiles;
  entry: TemplateCatalogueEntry;
  version: TemplateCatalogueVersion;
  isNewest: boolean;
  listedPlugins: ReadonlySet<string>;
  filesOnly: boolean;
  lower: ProjectChecker;
  add: (severity: Severity, code: string, message: string) => void;
}

/** Reviews one new version: its files, its package, its manifest and its lowering. */
async function reviewVersion(input: VersionInput): Promise<VersionReview> {
  const { head, entry, version, add } = input;
  const review: VersionReview = { version, manifest: null, project: null };
  if (version.checked !== undefined) {
    add(
      'error',
      'template.entry-invalid',
      `"checked" is written by the catalogue's re-check only; leave it out of ${TEMPLATE_ENTRY_FILE}.`,
    );
  }
  if (version.bedrock !== undefined) {
    add(
      'error',
      'template.entry-invalid',
      `"bedrock" is written by the catalogue's index only; leave it out of ${TEMPLATE_ENTRY_FILE}.`,
    );
  }
  const problems = versionFileProblems(head, entry.id, version);
  for (const problem of problems) add('error', 'template.files-differ', problem);
  const bytes = head.get(packagePath(entry.id, version.version));
  if (bytes === undefined) return review;
  if (bytes.byteLength > TEMPLATE_REVIEW_BYTES) {
    add(
      'review',
      'template.large',
      `The template is ${sizeWords(bytes.byteLength)}, more than ${sizeWords(TEMPLATE_REVIEW_BYTES)}; a maintainer looks at a large template, so the catalogue stays small.`,
    );
  }
  let pkg: TemplatePackage;
  try {
    pkg = readTemplatePackage(bytes);
  } catch (error) {
    add('error', 'template.package-invalid', (error as Error).message);
    return review;
  }
  const manifest = pkg.manifest;
  review.manifest = manifest;
  if (manifest.id !== entry.id || manifest.version !== version.version) {
    add(
      'error',
      'template.manifest-differs',
      `The template file says it is ${manifest.id} ${manifest.version}; its entry says ${entry.id} ${version.version}.`,
    );
  }
  const differs = MANIFEST_FIELDS.filter(
    (field) => canonicalJson(manifest[field]) !== canonicalJson(version[field]),
  );
  if (differs.length > 0) {
    add(
      'error',
      'template.manifest-differs',
      `The entry's ${differs.join(', ')} ${differs.length === 1 ? 'is' : 'are'} not what template.json says.`,
    );
  }
  if (input.isNewest) {
    const words = (['title', 'description', 'category', 'author'] as const).filter(
      (field) => entry[field] !== manifest[field],
    );
    if (words.length > 0) {
      add(
        'error',
        'template.manifest-differs',
        `The entry's ${words.join(', ')} ${words.length === 1 ? 'is' : 'are'} not what the newest version's template.json says.`,
      );
    }
  }
  if (pkg.picture === null) {
    add(
      'error',
      'template.no-picture',
      'The template has no picture.png; MCSuperMods adds one when you press Share it.',
    );
  } else if (sha256Hex(pkg.picture) !== version.picture) {
    add(
      'error',
      'template.picture-differs',
      `The picture.png inside the template is not ${entry.id}/${version.version}.png.`,
    );
  }
  if (manifest.hasScripts) {
    add(
      'review',
      'template.has-scripts',
      'It holds a script, a function or a rule; a maintainer reads them before it goes in.',
    );
  }
  for (const plugin of Object.keys(manifest.plugins)) {
    if (!input.listedPlugins.has(plugin)) {
      add(
        'error',
        'template.plugin-unlisted',
        `It needs the plugin ${plugin}, which the catalogue does not list; a template may need only listed plugins.`,
      );
    }
  }
  if (input.filesOnly) return review;
  const project = await input.lower(pkg);
  review.project = project;
  for (const error of project.errors) add('error', 'template.check-failed', error);
  if (project.unknownKinds.length > 0) {
    add(
      'error',
      'template.kind-unknown',
      `It holds things of a kind MCSuperMods does not know (${project.unknownKinds.join(', ')}) and names no plugin that adds them.`,
    );
  }
  if (project.pluginKinds.length > 0) {
    add(
      'review',
      'template.plugin-kinds',
      `Its things of the plugins' kinds (${project.pluginKinds.join(', ')}) were not lowered here; a maintainer checks them.`,
    );
  }
  for (const target of project.unknownTargets) {
    add(
      'note',
      'template.target-unknown',
      `It names ${target}, which this check does not know; it was not checked there.`,
    );
  }
  if (project.targets.length === 0 && project.errors.length === 0) {
    add(
      'error',
      'template.target-unknown',
      'None of the Minecraft versions it names is one this check knows.',
    );
  }
  for (const target of project.targets) {
    for (const error of target.errors) {
      add('error', 'template.check-failed', `On ${target.target}: ${error}`);
    }
    if (target.warnings > 0) {
      add(
        'note',
        'template.check-warnings',
        `On ${target.target}: ${target.warnings} warning(s), as the app would show them.`,
      );
    }
  }
  return review;
}

// ---- The verdict and the summary --------------------------------------------------------------

function finish(
  findings: Finding[],
  templates: TemplateReview[],
  projectChecked: boolean,
): TemplateCheckResult {
  const verdict: Verdict = findings.some((f) => f.severity === 'error')
    ? 'refused'
    : findings.some((f) => f.severity === 'review')
      ? 'review'
      : 'auto';
  const result = { verdict, findings, templates, projectChecked, summary: '' };
  result.summary = summaryOf(result);
  return result;
}

/** Where a template works, in words: "Java" or "Java and Bedrock" (ADR 0161 D3 as found). */
export function editionWords(editions: readonly TemplateEdition[]): string {
  return editions.includes('bedrock') ? 'Java and Bedrock' : 'Java';
}

/** What a template adds, in words: its kinds and counts. */
export function elementWords(elements: Readonly<Record<string, number>>): string {
  const parts = Object.entries(elements).map(([kind, count]) => `${count} × ${kind}`);
  return parts.length === 0 ? 'nothing' : parts.join(', ');
}

const VERDICT_LINE: Record<Verdict, string> = {
  refused: '**Refused.** Fix the errors below and share it again.',
  review:
    '**Waits for a maintainer.** The checks found nothing wrong, but what is below needs a person to approve it.',
  auto: '**Goes in by itself** once every check is green: a later template from a maker the catalogue knows, without scripts.',
};

/** The Markdown summary a maintainer reads. */
export function summaryOf(result: Omit<TemplateCheckResult, 'summary'>): string {
  const lines: string[] = ['# Template check', '', VERDICT_LINE[result.verdict], ''];
  if (!result.projectChecked) {
    lines.push('_Only the files were read in this run; the templates were not lowered._', '');
  }
  for (const template of result.templates) {
    const entry = template.entry;
    const name = entry === null ? template.id : `${entry.title} (\`${template.id}\`)`;
    const kind = {
      new: 'a new template',
      update: 'new version',
      listing: 'listing only',
      removed: 'leaves the catalogue',
    }[template.kind];
    lines.push(`## ${name}: ${kind}`, '');
    if (entry !== null) {
      lines.push(`- Owner: ${entry.owner}; made by ${entry.author}; ${entry.category}`);
      lines.push(`- In one sentence: ${entry.description}`);
    }
    if (template.listingChanges.length > 0) {
      lines.push(`- Listing changes: ${template.listingChanges.join(', ')}`);
    }
    lines.push('');
    for (const review of template.versions) {
      const version = review.version;
      lines.push(`### ${version.version}`, '');
      lines.push(`- **What it adds:** ${elementWords(version.elements)}`);
      lines.push(
        `- **Works on:** ${editionWords(version.editions)}; checked on ${version.targets.join(', ')}`,
      );
      const needs = Object.entries(version.plugins).map(([id, range]) => `${id} ${range}`);
      lines.push(`- **Needs:** ${needs.length === 0 ? 'no plugin' : needs.join(', ')}`);
      lines.push(`- **Licence:** ${LICENCE_WORDS[version.licence]}`);
      if (version.hasScripts) lines.push('- Has scripts');
      lines.push(`- **What changed:** ${version.changelog}`);
      lines.push(
        `- Package: ${version.file}, ${sizeWords(version.size)}, SHA-256 \`${version.sha256}\`; made with MCSuperMods ${version.madeWith}`,
      );
      if (review.project !== null) {
        for (const target of review.project.targets) {
          lines.push(
            `- On ${target.target}: ${target.ok ? 'added and lowered without an error' : `${target.errors.length} error(s)`}${target.warnings > 0 ? `, ${target.warnings} warning(s)` : ''}`,
          );
        }
      }
      lines.push('');
    }
  }
  const heading: Record<Severity, string> = {
    error: 'Errors',
    review: 'For a maintainer',
    note: 'Notes',
  };
  for (const severity of ['error', 'review', 'note'] as const) {
    const found = result.findings.filter((f) => f.severity === severity);
    if (found.length === 0) continue;
    lines.push(`## ${heading[severity]}`, '');
    for (const f of found) {
      const where =
        f.template === undefined ? '' : ` ${f.template}${f.version ? ` ${f.version}` : ''}:`;
      lines.push(`- \`${f.code}\`${where} ${f.message}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// ---- A version entry from a package ------------------------------------------------------------

/**
 * A version's entry for `template-entry.json`, read from its package, and the card's picture to
 * put beside it as `<version>.png` (for a maker who adds a template by a pull request).
 *
 * @throws {@link TemplateError} when the package is not valid or has no picture.
 */
export function describeTemplate(
  bytes: Uint8Array,
  options: { changelog: string; date: string },
): { version: TemplateCatalogueVersion; picture: Uint8Array; manifest: TemplateManifest } {
  const pkg = readTemplatePackage(bytes);
  if (pkg.picture === null) {
    throw new TemplateError('The template file', '', 'has no picture.png');
  }
  const m = pkg.manifest;
  return {
    manifest: m,
    picture: pkg.picture,
    version: {
      changelog: options.changelog,
      date: options.date,
      editions: m.editions,
      elements: m.elements,
      file: `${m.id}/${m.version}.msmtemplate`,
      hasScripts: m.hasScripts,
      licence: m.licence,
      madeWith: m.madeWith,
      picture: sha256Hex(pkg.picture),
      plugins: m.plugins,
      sha256: sha256Hex(bytes),
      size: bytes.byteLength,
      targets: m.targets,
      version: m.version,
    },
  };
}
