/**
 * The template model's tests (B1458): a mod opened from one of the library's examples in a
 * session over memory, and the ports the model takes, wired as the window wires them: the
 * session's reference index, lowering with the built-in plugins on the real targets, the kinds,
 * the versioned data folders and the library's templates. Every picture is MSM's own.
 */

import {
  createMemoryFileSystem,
  type Element,
  type ElementRef,
  lowerProjectAsync,
  type MemoryFileSystem,
  type Project,
} from '@msm/core';
import type { Target, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, loadTarget } from '@msm/targets';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import { buildSessionReferenceIndex } from '../../src/renderer/src/session/references';
import {
  kindSupportsFrom,
  type MadeTemplate,
  makeTemplate,
  type TemplateCheckPorts,
  type TemplateDetails,
  type TemplateFitPorts,
  versionedFoldersOf,
} from '../../src/renderer/src/templates/check';
import { gatherWithDefaults, templateBundle } from '../../src/renderer/src/templates/gather';
import { newSession } from '../session-fixture';

/** A mod opened from a library example. */
export async function exampleMod(
  exampleId: string,
  targetId?: string,
): Promise<{ session: ProjectSession; fs: MemoryFileSystem; project: Project }> {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  const example = session.library.examples.find((entry) => entry.id === exampleId);
  if (example === undefined) throw new Error(`No example ${exampleId}`);
  const opened = await session.newProject({
    bundle: example,
    ...(targetId === undefined ? {} : { targetId }),
  });
  if (!opened.ok) throw new Error('reason' in opened ? opened.reason : 'Cancelled.');
  return { session, fs, project: session.snapshot.project as Project };
}

/** An empty mod. */
export async function emptyMod(targetId?: string) {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  const opened = await session.newProject(targetId === undefined ? {} : { targetId });
  if (!opened.ok) throw new Error('reason' in opened ? opened.reason : 'Cancelled.');
  return { session, fs };
}

const loaded = new Map<string, Promise<Target>>();

/** A built-in target with its hooks (an older version's `convertLowered`). */
export function fullTarget(id: string): Promise<Target> {
  let found = loaded.get(id);
  if (found === undefined) {
    found = loadTarget(id).then((bundle) => {
      if (bundle === undefined) throw new Error(`No target ${id}`);
      return bundle.target;
    });
    loaded.set(id, found);
  }
  return found;
}

/** The facts of every built-in target, by id. */
export const TARGETS: ReadonlyMap<string, TargetFacts> = new Map(
  builtInTargets.map((bundle) => [bundle.target.id, bundle.target]),
);

/** Lowering as the window lowers: the plugins' expanders first, on the whole target. */
export async function lower(session: ProjectSession, project: Project, target: TargetFacts) {
  const full = await fullTarget(target.id);
  return (await lowerProjectAsync(project, session.registry, full, { plugins: builtInPlugins }))
    .problems;
}

/** The check's ports over a session. */
export function checkPorts(session: ProjectSession): TemplateCheckPorts {
  return {
    references: async (project) =>
      buildSessionReferenceIndex(project, session.registry, await session.schemas()).all(),
    lower: (project, target) => lower(session, project, target),
  };
}

/** The fit's ports over a session. */
export function fitPorts(session: ProjectSession): TemplateFitPorts {
  return {
    registry: session.registry,
    versionedFolders: versionedFoldersOf([...TARGETS.values()]),
    kindSupports: kindSupportsFrom(session.library.templates),
    lower: (project, target) => lower(session, project, target),
  };
}

/** An element of a project by id and kind. */
export function elementIn(project: Project | null, id: string, kind: string): Element | undefined {
  return project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === id && element.kind === kind);
}

/** Every element of a project, as `kind id`, sorted. */
export const thingsOf = (project: Project | null): string[] =>
  (project?.namespaces ?? [])
    .flatMap((namespace) => namespace.elements.map((element) => `${element.kind} ${element.id}`))
    .sort();

/** The dialog's fields for a made-up template (MSM's own words). */
export const DETAILS: TemplateDetails = {
  id: 'msmtests.amber_ore',
  title: 'Amber ore',
  description: 'An ore that drops ambers.',
  category: 'Blocks',
  version: '1.0.0',
  author: 'MSM tests',
  licence: 'CC-BY-4.0',
};

/** Save as a template, as the dialog will: gather with the defaults, check on the mod's versions. */
export async function saveTemplate(
  session: ProjectSession,
  chosen: readonly ElementRef[],
  name: string,
  options: { details?: Partial<TemplateDetails>; targets?: readonly TargetFacts[] } = {},
): Promise<MadeTemplate> {
  const project = session.snapshot.project as Project;
  const gathered = gatherWithDefaults(project, chosen);
  const bundle = await templateBundle(gathered, (namespace, path) =>
    session.readAsset(namespace, path),
  );
  return makeTemplate(
    {
      bundle,
      namespace: project.namespaces[0]?.name as string,
      name,
      targets: options.targets ?? project.targets.map((id) => TARGETS.get(id) as TargetFacts),
      details: { ...DETAILS, ...options.details },
      madeWith: '9.9.0',
      editions: ['java'],
      picture: null,
    },
    checkPorts(session),
  );
}
