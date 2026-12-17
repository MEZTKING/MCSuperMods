/**
 * Adding one of My templates to the open mod (ADR 0161 D4; B1460): main reads the kept package
 * (its SHA-256 checked against its record), core reads its entries, and B1458's model adds it as
 * one undo step with the name the user chose: placeholders replaced, clashes renamed, a thing
 * that does not fit the mod's version left out and named, a CC BY maker credited. The window
 * wires it over its own session and bridge ({@link windowAddDeps}); a test passes its own.
 *
 * @packageDocumentation
 */

import {
  type ElementRef,
  lowerProjectAsync,
  type Problem,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { readTemplateEntries, TemplateFormatError } from '@msm/core/template';
import type { ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import type { TemplateRef, TemplatesPlatform } from '../../../../shared/templates';
import { creditSession } from '../../bring-in/credit';
import { useUiStore } from '../../store/ui-store';
import { addTemplate, type TemplateSessionHost, templateSha512 } from '../add-template';
import { kindSupportsFrom, type TemplateFitPorts, versionedFoldersOf } from '../check';
import { formatWords } from '../words';
import { addedWords, USE_WORDS } from './words';

/** The session's part adding needs. */
export type AddMineSession = TemplateSessionHost & {
  readonly availableTargets: readonly TargetFacts[];
  loadTarget(id: string): Promise<TargetFacts | undefined>;
  readonly library: { readonly templates: readonly ElementTemplate[] };
};

/** What {@link addMyTemplate} needs. */
export interface AddMineDeps {
  readonly platform: Pick<TemplatesPlatform, 'read'>;
  readonly session: AddMineSession;
  /** The problems of lowering a project on a version (default: the built-in kinds' lowering). */
  lower?(project: Project, target: TargetFacts): Promise<readonly Problem[]>;
}

/** What adding said. */
export interface AddMineResult {
  /** The things added, first one first (the dialog opens it). */
  readonly added: readonly ElementRef[];
  /** "Added Ruby tools: 3 things.", then a sentence for each thing renamed or left out. */
  readonly sentences: readonly string[];
}

/** The base name a template takes from the words typed: lower case, `_` for spaces. */
export function templateBaseName(words: string): string {
  return words
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
}

/** The window's session and bridge, or `null` outside the window. */
export function windowAddDeps(): AddMineDeps | null {
  const session = creditSession() as unknown as AddMineSession | null;
  const platform = (globalThis as { msm?: { templates?: TemplatesPlatform } }).msm?.templates;
  if (session === null || platform === undefined) return null;
  return { platform, session };
}

/** Lowers on a built-in version with the kinds of the session; a version not loaded says nothing. */
function lowerWith(session: AddMineSession) {
  return async (project: Project, facts: TargetFacts): Promise<readonly Problem[]> => {
    const target = targetById(facts.id)?.target;
    if (target === undefined) return [];
    return (await lowerProjectAsync(project, session.registry as never, target)).problems;
  };
}

/**
 * Adds a kept template to the open mod under `name` (the words typed; see
 * {@link templateBaseName}), in `namespace` when given.
 *
 * @throws Error In words: no mod open, no name, a package main refused, or one core cannot read.
 */
export async function addMyTemplate(
  request: { readonly ref: TemplateRef; readonly name: string; readonly namespace?: string },
  deps: AddMineDeps,
): Promise<AddMineResult> {
  const name = templateBaseName(request.name);
  if (name === '') throw new Error(USE_WORDS.nameNeeded);
  const { session } = deps;
  const project = session.snapshot.project;
  if (project === null) throw new Error('Open a mod first.');
  const read = await deps.platform.read(request.ref);
  if (!read.ok) throw new Error(read.message);
  let template: ReturnType<typeof readTemplateEntries>;
  try {
    template = readTemplateEntries(read.entries);
  } catch (error) {
    if (error instanceof TemplateFormatError) throw new Error(formatWords(error.message));
    throw error;
  }
  const targets: TargetFacts[] = [];
  for (const id of project.targets) {
    const facts =
      session.availableTargets.find((entry) => entry.id === id) ?? (await session.loadTarget(id));
    if (facts !== undefined) targets.push(facts);
  }
  const fit: TemplateFitPorts = {
    registry: session.registry as unknown as TemplateFitPorts['registry'],
    versionedFolders: versionedFoldersOf([...session.availableTargets, ...targets]),
    kindSupports: kindSupportsFrom(session.library.templates),
    lower: deps.lower ?? lowerWith(session),
  };
  const result = await addTemplate(session, {
    template,
    name,
    ...(request.namespace === undefined ? {} : { namespace: request.namespace }),
    targets,
    fit,
    sha512: await templateSha512(read.entries),
  });
  return {
    added: result.added,
    sentences: [
      addedWords(template.manifest.title, result.added.length + result.merged.length),
      ...result.renamed.map((each) => each.sentence),
      ...result.leftOut.map((each) => each.sentence),
    ],
  };
}

/**
 * The Add dialog's **Create** on one of My templates: adds it over the window's session, opens
 * the first thing added and says what was done (renames and things left out included) in the
 * status message.
 *
 * @throws Error In words, as {@link addMyTemplate}; outside the window, "Open a mod first.".
 */
export async function addFromDialog(request: {
  readonly ref: TemplateRef;
  readonly name: string;
  readonly namespace?: string;
}): Promise<void> {
  const deps = windowAddDeps();
  if (deps === null) throw new Error('Open a mod first.');
  const result = await addMyTemplate(request, deps);
  const store = useUiStore.getState();
  const first = result.added[0];
  if (first !== undefined)
    store.navigateTo({ id: first.id as ResourceLocation, kind: first.kind }, null);
  store.setMessage({ kind: 'info', text: result.sentences.join('\n') });
}
