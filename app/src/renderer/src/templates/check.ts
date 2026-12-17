/**
 * The template's check (ADR 0161 D3, D4; B1458), pure, with main's and the session's answers
 * injected:
 *
 * - **At Save** ({@link checkTemplate}, {@link makeTemplate}): the placeholders written by
 *   core's textual rule, the result added to an empty project in memory under other names, the
 *   reference index rebuilt there, and a template refused when a name one of its things used
 *   stops being found (B1450 KQ6); then lowered on each version the mod is on, a thing that does
 *   not work there refused in words.
 * - **At adding** ({@link templateFit}): each thing that does not fit the mod's version, by the
 *   four steps of ADR 0161 D4 as found, in order: its kind is known; the template was checked on
 *   that version or the kind works there; the kind's data folder is not newer than the version
 *   (`folders.dataSince`); lowering there gives no error.
 *
 * @packageDocumentation
 */

import {
  createElement,
  createEmptyProject,
  type Element,
  type ElementRef,
  type Json,
  mediaTypeForPath,
  type Problem,
  type Project,
  type Reference,
  type ResourceLocation,
} from '@msm/core';
import {
  elementCounts,
  fromPlaceholders,
  holdsScripts,
  type TemplateEdition,
  type TemplateEntry,
  TemplateFormatError,
  type TemplateManifest,
  templateEntries,
  toPlaceholders,
} from '@msm/core/template';
import type { ContentBundle, ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { displayNameOf } from '../session/plain-problems';
import { assetId, refKey } from './gather';
import { brokenReferenceWords, doesNotWorkWords, formatWords, LEFT_OUT_WORDS } from './words';

/** The names a template is tried under at Save: never a mod's (`msm_` is MSM's own). */
const PROBE_NAMESPACE = 'msm_template_check';
const PROBE_NAME = 'msm_probe';

/** One thing the check says, in words. */
export interface TemplateProblem {
  readonly severity: 'error' | 'warning';
  readonly sentence: string;
  /** The thing it is about, in the names the user gave. */
  readonly element?: ElementRef;
}

/** What the check needs of the session. */
export interface TemplateCheckPorts {
  /** Every reference in a project (the session's reference index rebuilt on it). */
  references(project: Project): readonly Reference[] | Promise<readonly Reference[]>;
  /** The problems of lowering a project on a version (`lowerProjectAsync` with the plugins). */
  lower(project: Project, target: TargetFacts): Promise<readonly Problem[]>;
}

/**
 * A bundle as a project in memory: its elements and its files' records (the bytes are not
 * needed to lower or to index).
 */
export function bundleProject(bundle: ContentBundle, targets: readonly string[]): Project {
  const project = createEmptyProject('Template', { targets: [...targets] });
  const space = (name: string) => {
    const found = project.namespaces.find((entry) => entry.name === name);
    if (found !== undefined) return found;
    const made = { name, elements: [], assets: [] };
    project.namespaces.push(made);
    return made;
  };
  for (const entry of bundle.elements) {
    space(entry.id.slice(0, entry.id.indexOf(':'))).elements.push(
      createElement({
        id: entry.id,
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => '1970-01-01T00:00:00.000Z',
      }),
    );
  }
  for (const asset of bundle.assets) {
    space(asset.namespace).assets.push({
      path: asset.path,
      mediaType: mediaTypeForPath(asset.path),
    });
  }
  return project;
}

/** The plain name of a bundle's thing for a sentence (its display name, else its id in words). */
const nameOf = (entry: { id: string; data?: Json }): string =>
  displayNameOf({ data: entry.data ?? null, id: entry.id } as Element);

/** Each element's references, resolved and not, by its index in `bundle`. */
async function referencesByElement(
  bundle: ContentBundle,
  ports: TemplateCheckPorts,
): Promise<{ resolved: Set<string>; unresolved: Reference[] }[]> {
  const project = bundleProject(bundle, []);
  const known = new Set<string>(bundle.elements.map((entry) => entry.id));
  for (const asset of bundle.assets) known.add(assetId(asset));
  const index = new Map(bundle.elements.map((entry, i) => [refKey(entry), i]));
  const out = bundle.elements.map(() => ({
    resolved: new Set<string>(),
    unresolved: [] as Reference[],
  }));
  for (const reference of await ports.references(project)) {
    const entry = out[index.get(`${reference.fromKind ?? ''} ${reference.from}`) ?? -1];
    if (entry === undefined || reference.to.startsWith('minecraft:')) continue;
    if (known.has(reference.to)) entry.resolved.add(reference.to);
    else entry.unresolved.push(reference);
  }
  return out;
}

/** What {@link checkTemplate} found. */
export interface TemplateCheck {
  /** The bundle with placeholders, or `null` when they could not be written. */
  readonly placeheld: ContentBundle | null;
  readonly problems: readonly TemplateProblem[];
}

/**
 * The check at Save: placeholders, the references once added under other names, and lowering
 * on each of the mod's versions.
 *
 * @param input - The gathered bundle in the mod's names, the mod's namespace, the template's base
 *   name and the mod's versions.
 * @param ports - The session's reference index and lowering.
 */
export async function checkTemplate(
  input: {
    readonly bundle: ContentBundle;
    readonly namespace: string;
    readonly name: string;
    readonly targets: readonly TargetFacts[];
  },
  ports: TemplateCheckPorts,
): Promise<TemplateCheck> {
  const { bundle, namespace, name } = input;
  let placeheld: ContentBundle;
  let probe: ContentBundle;
  const probeName = name === PROBE_NAME ? `${PROBE_NAME}_b` : PROBE_NAME;
  try {
    placeheld = toPlaceholders(bundle, namespace, name);
    probe = fromPlaceholders(placeheld, PROBE_NAMESPACE, probeName);
  } catch (error) {
    if (!(error instanceof TemplateFormatError)) throw error;
    return {
      placeheld: null,
      problems: [{ severity: 'error', sentence: formatWords(error.message) }],
    };
  }
  const back = (text: string): string =>
    text.replaceAll(PROBE_NAMESPACE, namespace).replaceAll(probeName, name);
  const problems: TemplateProblem[] = [];
  const before = await referencesByElement(bundle, ports);
  const after = await referencesByElement(probe, ports);
  for (const [i, entry] of bundle.elements.entries()) {
    const was = before[i]?.resolved;
    for (const reference of after[i]?.unresolved ?? []) {
      // Only a name that was found before the placeholders: the others were never the template's.
      if (was?.has(back(reference.to)) !== true) continue;
      problems.push({
        severity: 'error',
        sentence: brokenReferenceWords(nameOf(entry), back(reference.to)),
        element: { id: entry.id, kind: entry.kind },
      });
    }
  }
  const project = bundleProject(
    probe,
    input.targets.map((target) => target.id),
  );
  const index = new Map(probe.elements.map((entry, i) => [refKey(entry), i]));
  for (const target of input.targets) {
    for (const problem of await ports.lower(project, target)) {
      if (problem.severity !== 'error' || problem.elementId === undefined) continue;
      const at = index.get(`${problem.elementKind ?? ''} ${problem.elementId}`);
      const entry = at === undefined ? undefined : bundle.elements[at];
      if (entry === undefined) continue;
      problems.push({
        severity: 'error',
        sentence: doesNotWorkWords(nameOf(entry), target.mcVersion, back(problem.message)),
        element: { id: entry.id, kind: entry.kind },
      });
    }
  }
  return { placeheld, problems };
}

/** What the Save dialog asks for, besides the things: the manifest's own fields. */
export type TemplateDetails = Pick<
  TemplateManifest,
  'id' | 'title' | 'description' | 'category' | 'version' | 'author' | 'licence'
>;

/** What {@link makeTemplate} gives. */
export type MadeTemplate =
  | {
      readonly ok: true;
      readonly manifest: TemplateManifest;
      /** The package's entries, sorted, for main to zip (`templates:*`, B1456). */
      readonly entries: readonly TemplateEntry[];
      readonly problems: readonly TemplateProblem[];
    }
  | { readonly ok: false; readonly problems: readonly TemplateProblem[] };

/**
 * Checks a gathered bundle and makes the package's entries: the manifest from the dialog's
 * fields, the kinds and counts, "Has scripts" and the versions it was checked on.
 */
export async function makeTemplate(
  input: {
    readonly bundle: ContentBundle;
    readonly namespace: string;
    readonly name: string;
    readonly targets: readonly TargetFacts[];
    readonly details: TemplateDetails;
    /** The MCSuperMods version saving it. */
    readonly madeWith: string;
    /** From `editions.ts` (`['java']` when nothing says more). */
    readonly editions: readonly TemplateEdition[];
    /** The plugins its kinds need, id to range. */
    readonly plugins?: Readonly<Record<string, string>>;
    readonly picture: Uint8Array | null;
  },
  ports: TemplateCheckPorts,
): Promise<MadeTemplate> {
  const check = await checkTemplate(input, ports);
  const { placeheld, problems } = check;
  if (placeheld === null || problems.some((problem) => problem.severity === 'error')) {
    return { ok: false, problems };
  }
  const manifest: TemplateManifest = {
    ...input.details,
    formatVersion: 1,
    madeWith: input.madeWith,
    targets: input.targets.map((target) => target.id).sort(),
    editions: [...input.editions],
    plugins: { ...input.plugins },
    elements: elementCounts(placeheld.elements),
    hasScripts: holdsScripts(placeheld.elements),
  };
  try {
    return {
      ok: true,
      manifest,
      entries: templateEntries(placeheld, manifest, input.picture),
      problems,
    };
  } catch (error) {
    if (!(error instanceof TemplateFormatError)) throw error;
    return { ok: false, problems: [{ severity: 'error', sentence: formatWords(error.message) }] };
  }
}

// Fit on the mod's version ----------------------------------------------------------------------

/** What the fit needs of the session. */
export interface TemplateFitPorts {
  /** The session's kinds. */
  readonly registry: { get(kind: string): unknown };
  /** The data folders some version has only from a version on ({@link versionedFoldersOf}). */
  readonly versionedFolders: ReadonlySet<string>;
  /** Whether a kind works on a version ({@link kindSupportsFrom}); `undefined`: nothing says. */
  readonly kindSupports?: (kind: string, target: TargetFacts) => boolean | undefined;
  /** The problems of lowering a project on a version. */
  lower(project: Project, target: TargetFacts): Promise<readonly Problem[]>;
}

/** A thing of a template that does not fit one of the mod's versions. */
export interface TemplateMisfit {
  readonly element: ElementRef;
  /** Which of the four steps it failed. */
  readonly step: 'kind' | 'target' | 'folder' | 'lowering';
  readonly target: TargetFacts;
  readonly sentence: string;
}

/** Every `folders.dataSince` key any of the versions names (ADR 0149 D4, ADR 0158 A4). */
export function versionedFoldersOf(targets: readonly TargetFacts[]): Set<string> {
  return new Set(targets.flatMap((target) => Object.keys(target.folders.dataSince ?? {})));
}

/**
 * Whether a kind works on a version, from the library's templates of that kind: one with no
 * `supports`, or whose `supports` allows the version, says yes; a kind without templates says
 * nothing.
 */
export function kindSupportsFrom(
  templates: readonly ElementTemplate[],
): (kind: string, target: TargetFacts) => boolean | undefined {
  return (kind, target) => {
    const own = templates.filter((template) => template.kind === kind);
    if (own.length === 0) return undefined;
    return own.some((template) => template.supports?.(target) ?? true);
  };
}

/**
 * The things of a template, its placeholders replaced, that do not fit the mod's versions: one
 * misfit a thing, the first step it fails on the first version it fails on.
 *
 * @param bundle - The template's things in the mod's names.
 * @param checkedOn - The versions the template was checked on (its manifest's `targets`).
 * @param targets - The mod's versions.
 * @param ports - The session's kinds and lowering.
 */
export async function templateFit(
  bundle: ContentBundle,
  checkedOn: readonly string[],
  targets: readonly TargetFacts[],
  ports: TemplateFitPorts,
): Promise<TemplateMisfit[]> {
  const misfits = new Map<string, TemplateMisfit>();
  for (const target of targets) {
    const fitting: ContentBundle['elements'] = [];
    for (const entry of bundle.elements) {
      const key = refKey(entry);
      if (misfits.has(key)) continue;
      const folder = entry.kind.startsWith('minecraft:') ? entry.kind.slice(10) : '';
      const step =
        ports.registry.get(entry.kind) === undefined
          ? 'kind'
          : !checkedOn.includes(target.id) && ports.kindSupports?.(entry.kind, target) === false
            ? 'target'
            : ports.versionedFolders.has(folder) &&
                target.folders.dataSince?.[folder as never] === undefined
              ? 'folder'
              : null;
      if (step === null) fitting.push(entry);
      else misfits.set(key, misfitOf(entry, step, target));
    }
    if (fitting.length === 0) continue;
    const project = bundleProject({ elements: fitting, assets: bundle.assets }, [target.id]);
    for (const problem of await ports.lower(project, target)) {
      if (problem.severity !== 'error' || problem.elementId === undefined) continue;
      const entry = fitting.find(
        (each) =>
          each.id === problem.elementId &&
          (problem.elementKind === undefined || each.kind === problem.elementKind),
      );
      if (entry !== undefined && !misfits.has(refKey(entry))) {
        misfits.set(refKey(entry), misfitOf(entry, 'lowering', target));
      }
    }
  }
  return [...misfits.values()];
}

function misfitOf(
  entry: { id: ResourceLocation | string; kind: string },
  step: TemplateMisfit['step'],
  target: TargetFacts,
): TemplateMisfit {
  const name = nameOf(entry);
  return {
    element: { id: entry.id, kind: entry.kind },
    step,
    target,
    sentence:
      step === 'kind' ? LEFT_OUT_WORDS.kind(name) : LEFT_OUT_WORDS[step](name, target.mcVersion),
  };
}
