/**
 * What **See it** draws of a template (ADR 0161 D8 as found, B1450 KQ7; B1461): the package's
 * things with their placeholders put back under a preview namespace and name, laid over an empty
 * project on one of the versions the template was checked on, and the Creator's plan of adding
 * them to it, so the Creator's own preview (`CreatorPreview`, its Live tab over `BundleLiveView`)
 * draws them as it draws a flow. Nothing is added to any mod; nothing is written.
 *
 * Pure: no React, no window. Imported by the lazy See it chunk only.
 *
 * @packageDocumentation
 */

import { createEmptyProject, type Project } from '@msm/core';
import {
  fromPlaceholders,
  readTemplateEntries,
  TEMPLATE_NAME_PATTERN,
  type TemplateEntry,
  TemplateFormatError,
  type TemplateManifest,
} from '@msm/core/template';
import type { ContentBundle } from '@msm/plugin-api';
import { type CreatorPlan, planCreate } from '../../changeset/creator-sets';

/** The namespace a template is drawn in (the search preview's and the Examples pane's). */
export const SEE_IT_NAMESPACE = 'my_mod';

/** The base name a template is drawn with when its title gives none. */
export const SEE_IT_FALLBACK_NAME = 'thing';

/** What See it says when a template cannot be drawn. */
export const seeItRefusedWords = (why: string): string => `This template cannot be shown: ${why}`;

/**
 * The base name a template is drawn with: the first word of its title in lower case ("Ruby
 * tiles" draws `my_mod:ruby`, `my_mod:ruby_tiles` for `{{name}}_tiles`), else
 * {@link SEE_IT_FALLBACK_NAME}.
 */
export function seeItName(title: string): string {
  const word = (title.trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return TEMPLATE_NAME_PATTERN.test(word) && word.length >= 3 ? word : SEE_IT_FALLBACK_NAME;
}

/** A template ready to draw. */
export interface SeeItPreview {
  readonly manifest: TemplateManifest;
  /** The template's things and files in the preview's names. */
  readonly bundle: ContentBundle;
  /** An empty project on {@link targetId}. */
  readonly project: Project;
  /** The version it is drawn on, or `null` when none is known here. */
  readonly targetId: string | null;
  /** The Creator's plan of adding the things to {@link project}, or `null` when it cannot plan. */
  readonly plan: CreatorPlan | null;
}

/**
 * Reads a package's entries into a preview.
 *
 * @param entries - The package's files (main's `openedEntries`).
 * @param options.knownTarget - Whether this copy of MCSuperMods has a version (`targetById`).
 * @param options.fallbackTarget - The version to draw on when the template names none known here.
 * @param options.isKnownKind - Whether a kind is registered (the session's registry).
 * @throws Error In words when the package cannot be read or its names do not work.
 */
export function seeItPreview(
  entries: readonly TemplateEntry[],
  options: {
    readonly knownTarget: (id: string) => boolean;
    readonly fallbackTarget: string | null;
    readonly isKnownKind: (kind: string) => boolean;
  },
): SeeItPreview {
  let manifest: TemplateManifest;
  let bundle: ContentBundle;
  try {
    const read = readTemplateEntries(entries);
    manifest = read.manifest;
    bundle = fromPlaceholders(read.bundle, SEE_IT_NAMESPACE, seeItName(manifest.title));
  } catch (error) {
    if (error instanceof TemplateFormatError) throw new Error(seeItRefusedWords(error.message));
    throw error;
  }
  const targetId = manifest.targets.find(options.knownTarget) ?? options.fallbackTarget;
  const project = createEmptyProject('My mod', { targets: targetId === null ? [] : [targetId] });
  let plan: CreatorPlan | null = null;
  try {
    plan = planCreate(
      bundle,
      project,
      { flowId: `template:${manifest.id}`, setId: 'see-it', values: {} },
      options.isKnownKind,
    );
  } catch {
    plan = null;
  }
  return { manifest, bundle, project, targetId, plan };
}
