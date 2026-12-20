/**
 * The library on Bedrock (ADR 0155 D14, A11): every starter (each parameter at its default) and
 * every example the target offers, built into a project of its own and exported by the real
 * exporter, with how each fares. The floor is the count of entries that export with nothing left
 * out; `floor.json` pins it a target and a drop fails.
 *
 * @packageDocumentation
 */

import type { BedrockAddonResult } from '@msm/exporters/bedrock-addon';
import type { Element, ExampleProject, ProjectStarter } from '@msm/plugin-api';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import type { ProjectContent, TargetAddon } from './gather.ts';

/** The namespace every library entry is built in. */
export const LIBRARY_NAMESPACE = 'msm_library';

/** One library entry built for a target. */
export interface LibraryEntry {
  /** `starter:<id>` or `example:<id>`. */
  key: string;
  project: ProjectContent;
}

/** A bundle element as a project element (fixed metadata, so the bytes do not change). */
function asElement(item: { id: string; kind: string; data: unknown }): Element {
  return {
    formatVersion: 1,
    id: item.id as Element['id'],
    kind: item.kind,
    data: item.data as Element['data'],
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  } as Element;
}

async function built(
  key: string,
  title: string,
  entry: ProjectStarter | ExampleProject,
  addon: TargetAddon,
  namespace: string,
): Promise<LibraryEntry> {
  const parameters = 'parameters' in entry ? (entry.parameters ?? []) : [];
  const values = Object.fromEntries(parameters.map((one) => [one.id, one.default]));
  const bundle = await entry.build({
    namespace,
    projectName: title,
    target: addon.targetFacts,
    values,
  });
  return {
    key,
    project: {
      name: title,
      description: entry.description,
      elements: bundle.elements.map(asElement),
      assets: bundle.assets.map((asset) => ({
        path: `assets/${asset.namespace}/${asset.path}`,
        bytes: asset.bytes,
      })),
    },
  };
}

/**
 * Every starter and every example the target offers, built. Each is built in
 * {@link LIBRARY_NAMESPACE} unless `namespaceOf` names one an entry (the server check puts
 * several entries in one world, so each needs its own namespace).
 */
export async function libraryEntries(
  addon: TargetAddon,
  namespaceOf: (index: number) => string = () => LIBRARY_NAMESPACE,
): Promise<LibraryEntry[]> {
  const out: LibraryEntry[] = [];
  for (const starter of libraryStarters) {
    out.push(
      await built(`starter:${starter.id}`, starter.title, starter, addon, namespaceOf(out.length)),
    );
  }
  for (const example of libraryExamples) {
    if (example.supports !== undefined && !example.supports(addon.targetFacts)) continue;
    out.push(
      await built(`example:${example.id}`, example.title, example, addon, namespaceOf(out.length)),
    );
  }
  return out;
}

/** How one entry fares on Bedrock. */
export type EntryFit =
  /** Every element goes as it is (or is carried by the ones that use it). */
  | 'whole'
  /** Nothing is left out, but something goes with changes. */
  | 'changes'
  /** Some elements go and some are left out. */
  | 'partly'
  /** Nothing of it goes. */
  | 'none'
  /** It has nothing Bedrock could take (only the pack's metadata). */
  | 'empty';

/** An entry's fit from its export's plan. */
export function fitOf(result: BedrockAddonResult): EntryFit {
  const elements = result.plan.elements;
  if (elements.length === 0) return 'empty';
  const going = elements.filter((one) => one.status === 'goes' || one.status === 'changes');
  const left = elements.filter((one) => one.status === 'left-out');
  if (left.length === 0) {
    if (going.length === 0) return 'empty';
    const changed = going.some((one) => one.status === 'changes') || result.plan.leftOut.length > 0;
    return changed ? 'changes' : 'whole';
  }
  return going.length === 0 ? 'none' : 'partly';
}
