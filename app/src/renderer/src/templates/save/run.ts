/**
 * **Save as a template…**'s save (ADR 0161 D4; B1459), loaded when the user presses **Save**:
 * gathers the chosen things with the ticks left on (`../gather.ts`), reads their pictures and
 * sounds, decides **Works on** from Export for Bedrock's plan (`../editions.ts`), writes the
 * placeholders and checks the result on each of the mod's versions (`../check.ts`), and hands
 * the package's entries to main (`templates:save`, B1456), which keeps it in My templates. Pure,
 * with the session's and main's answers injected (`ports.ts` in the window).
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Project } from '@msm/core';
import { TEMPLATE_LIMITS, type TemplateEdition, type TemplateEntry } from '@msm/core/template';
import type { ContentBundle, TargetFacts } from '@msm/plugin-api';
import type {
  TemplateAnswer,
  TemplateListItem,
  TemplateRecord,
} from '../../../../shared/templates';
import { makeTemplate, type TemplateCheckPorts } from '../check';
import type { TemplateEditions } from '../editions';
import { gatherTemplate, templateBundle } from '../gather';
import {
  baseNameOf,
  formProblems,
  namespaceOf,
  nextTemplateVersion,
  type SaveTemplateForm,
  templateIdOf,
} from './model';

/**
 * The card's picture: the template's first PNG under `textures/` no larger than the format's
 * limit, or `null` (main's card then draws none).
 */
export function pictureOf(bundle: ContentBundle): Uint8Array | null {
  const pngs = bundle.assets
    .filter((asset) => asset.path.endsWith('.png') && asset.bytes !== undefined)
    .sort(
      (a, b) => Number(!a.path.startsWith('textures/')) - Number(!b.path.startsWith('textures/')),
    );
  for (const asset of pngs) {
    const bytes = asset.bytes as Uint8Array;
    if (bytes.byteLength > 0 && bytes.byteLength <= TEMPLATE_LIMITS.pictureBytes) return bytes;
  }
  return null;
}

/** The plugins a template's kinds need, id to `^<version>`, built-in kinds left out. */
export function pluginsNeeded(
  elements: readonly { kind: string }[],
  pluginOf: (kind: string) => { id: string; version: string } | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const element of elements) {
    const plugin = pluginOf(element.kind);
    if (plugin === undefined) continue;
    out[plugin.id] = /^\d+\.\d+\.\d+/.test(plugin.version) ? `^${plugin.version}` : '*';
  }
  return out;
}

/** What the save needs of the session and of main. */
export interface SaveTemplatePorts extends TemplateCheckPorts {
  /** Reads a file of the mod. */
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  /** The mod's versions, as facts. */
  targets(): Promise<readonly TargetFacts[]>;
  /** **Works on** from Export for Bedrock's plan; `null` when the window has no plan. */
  editions(elements: readonly Element[]): Promise<TemplateEditions | null>;
  /** This MCSuperMods' version. */
  madeWith(): Promise<string>;
  /** The third-party plugin that gives a kind, with its version; built-in kinds give none. */
  pluginOf(kind: string): { id: string; version: string } | undefined;
  /** My templates (for the next version of the same id). */
  list(): Promise<readonly TemplateListItem[]>;
  /** Keeps the package's entries in My templates (`templates:save`). */
  save(request: { entries: TemplateEntry[] }): Promise<TemplateAnswer<{ record: TemplateRecord }>>;
}

/** What {@link saveAsTemplate} did. */
export type SaveTemplateResult =
  | {
      readonly ok: true;
      readonly record: TemplateRecord;
      /** **Works on** in words. */
      readonly worksOn: string;
      /** "On Bedrock, 3 of its 12 things are left out.", or `null`. */
      readonly bedrock: string | null;
      /** How long the save took, in milliseconds. */
      readonly ms: number;
    }
  | { readonly ok: false; readonly sentences: readonly string[] };

/**
 * Saves the chosen things, with the ticks left on, as a template in My templates.
 *
 * @param input - The open mod, the chosen things, the ticked offers by `kind id`, the fields.
 * @param ports - The session's and main's answers.
 */
export async function saveAsTemplate(
  input: {
    readonly project: Project;
    readonly chosen: readonly ElementRef[];
    readonly ticked: ReadonlySet<string>;
    readonly form: SaveTemplateForm;
  },
  ports: SaveTemplatePorts,
  now: () => number = () => performance.now(),
): Promise<SaveTemplateResult> {
  const start = now();
  const problems = formProblems(input.form);
  if (problems.length > 0) return { ok: false, sentences: problems };
  const gathered = gatherTemplate(input.project, input.chosen, input.ticked);
  const bundle = await templateBundle(gathered, (namespace, path) =>
    ports.readAsset(namespace, path),
  );
  const [targets, editions, madeWith, kept] = await Promise.all([
    ports.targets(),
    ports.editions(gathered.elements).catch(() => null),
    ports.madeWith(),
    ports.list().catch(() => [] as TemplateListItem[]),
  ]);
  const form = input.form;
  const id = templateIdOf(form);
  const made = await makeTemplate(
    {
      bundle,
      namespace: namespaceOf(input.chosen),
      name: baseNameOf(input.chosen),
      targets,
      details: {
        id,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category.trim() === '' ? 'Other' : form.category.trim(),
        version: nextTemplateVersion(kept, id),
        author: form.author.trim(),
        licence: form.licence,
      },
      madeWith,
      editions: editions?.editions ?? (['java'] as TemplateEdition[]),
      plugins: pluginsNeeded(gathered.elements, ports.pluginOf),
      picture: pictureOf(bundle),
    },
    ports,
  );
  if (!made.ok) {
    return {
      ok: false,
      sentences: made.problems
        .filter((problem) => problem.severity === 'error')
        .map((problem) => problem.sentence),
    };
  }
  const answer = await ports.save({ entries: [...made.entries] });
  if (!answer.ok) return { ok: false, sentences: [answer.message] };
  return {
    ok: true,
    record: answer.record,
    worksOn: editions?.words ?? 'Java',
    bedrock: editions?.sentence ?? null,
    ms: Math.round(now() - start),
  };
}
