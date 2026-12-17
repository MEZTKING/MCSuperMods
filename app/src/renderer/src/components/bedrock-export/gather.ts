/**
 * The window's half of Export for Bedrock (ADR 0155 D8; B1312): every element of the open mod
 * through its kind's `lowerBedrock`, with its Bedrock identifier and the mod's picture names made
 * by the exporter's own identifier rules, the mod's pictures and sounds named by their paths
 * (main reads them), the pack picture, and the add-on record the mod keeps in its settings. The
 * add-on facts come from main (`bedrockExport:facts`), once a target.
 *
 * The pack's own metadata (`msm:mod` and `pack.mcmeta`) is not sent: the manifests are the
 * add-on's metadata (as `tools/check-bedrock-addon/gather.ts` does). An element of a third-party
 * plugin's kind is sent with no lowering and {@link BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT}: such
 * plugins run in their sandbox and their Bedrock lowering is not called yet. A kind with neither
 * hook is sent as left out, and the exporter says its default sentence.
 *
 * Loaded with the dialog (a lazy chunk). From `@msm/exporters/bedrock-addon` it takes only the
 * identifier rules, which are small; the assembler is main's.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type {
  BedrockAddonElement,
  BedrockAddonOutput,
  BedrockAddonRecord,
} from '@msm/exporters/bedrock-addon';
import { bedrockIdentifier, bedrockPictureName, picturePath } from '@msm/exporters/bedrock-addon';
import type { BedrockAddonFacts, ElementKind, TargetFacts } from '@msm/plugin-api';
import {
  BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT,
  BEDROCK_EXPORT_RECORD_SETTING,
  type BedrockExportPlatform,
  type BedrockExportRequest,
} from '../../../../shared/bedrock-export';
import { displayNameOf } from '../../session/plain-problems';

/** The kinds that are the pack's own metadata, never sent. */
export const PACK_METADATA_KINDS: readonly string[] = ['minecraft:pack_mcmeta', 'msm:mod'];

/** The sentence for an element whose kind's Bedrock lowering failed. */
export const BEDROCK_LOWERING_FAILED =
  'MCSuperMods could not turn this into Bedrock’s files, so it is left out.';

/** What the gatherer reads of the open mod. */
export interface BedrockGatherSource {
  /** The open mod. */
  readonly project: Project;
  /** The facts of the mod's Java target. */
  readonly target: TargetFacts;
  /** The kind of an id, as the session registered it. */
  kindOf(kind: string): ElementKind | undefined;
  /** Whether a kind is a third-party plugin's. */
  isPluginKind(kind: string): boolean;
}

/** What the user chose in the dialog. */
export interface BedrockExportChoices {
  /** One `.mcaddon` (the default), two `.mcpack` files or two folders. */
  readonly output: BedrockAddonOutput;
  /** **New UUIDs** (More options). */
  readonly newUuids: boolean;
  /** The version set under More options; otherwise the record's patch goes up by one. */
  readonly version?: readonly [number, number, number];
  /** The UUIDs a new record takes (the plan's, so the card and the add-on agree). */
  readonly uuids?: BedrockAddonRecord['uuids'];
}

/** The default choices: one `.mcaddon`, the record's UUIDs, the next version. */
export const DEFAULT_CHOICES: BedrockExportChoices = { output: 'mcaddon', newUuids: false };

/**
 * The project files the add-on may carry: pictures and sounds, and the Bedrock files kept as
 * they are (`kept/bedrock/<pack>/<path>`, a structure brought in with a Bedrock pack, ADR 0160
 * D4), which the assembler writes byte for byte.
 */
const CARRIED = /\.(png|ogg)$|^kept\/bedrock\//;

/** The pack picture's place, `pack.png` at the root of a namespace's assets. */
const PACK_PICTURE = 'pack.png';

const facts = new Map<string, Promise<BedrockAddonFacts>>();

/**
 * The add-on facts of a target, asked of main once (a failed answer is asked again next time).
 *
 * @throws Error With main's sentence when the target has no Bedrock facts.
 */
export function bedrockFacts(
  platform: BedrockExportPlatform,
  targetId: string,
): Promise<BedrockAddonFacts> {
  let pending = facts.get(targetId);
  if (pending === undefined) {
    pending = platform.facts({ targetId }).then((answer) => {
      if (answer.ok) return answer.facts;
      facts.delete(targetId);
      throw new Error(answer.message);
    });
    facts.set(targetId, pending);
  }
  return pending;
}

/** Forgets the facts asked so far (tests). */
export function clearBedrockFacts(): void {
  facts.clear();
}

/** Plain text of a pack description, which may be a text component. */
export function descriptionText(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((part) => descriptionText(part)).join('');
  if (value === null || value === undefined) return '';
  const extra = value.extra;
  return descriptionText(value.text) + (Array.isArray(extra) ? descriptionText(extra) : '');
}

/** The mod's pack description, from its `pack.mcmeta`. */
function packDescription(project: Project): string {
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== 'minecraft:pack_mcmeta') continue;
      const data = element.data;
      const pack =
        typeof data === 'object' && data !== null && !Array.isArray(data) ? data.pack : undefined;
      if (typeof pack === 'object' && pack !== null && !Array.isArray(pack)) {
        return descriptionText(pack.description).trim();
      }
    }
  }
  return '';
}

/** Every element of the mod, namespace by namespace. */
function elementsOf(project: Project): Element[] {
  return project.namespaces.flatMap((namespace) => namespace.elements);
}

/**
 * One element through its kind's Bedrock lowering, or the sentence why it has none.
 */
async function gatherElement(
  element: Element,
  source: BedrockGatherSource,
  addonFacts: BedrockAddonFacts,
  pictureOf: (java: string) => string | undefined,
): Promise<BedrockAddonElement> {
  const ref = { id: element.id, kind: element.kind };
  const named = { element: ref, name: displayNameOf(element) };
  if (source.isPluginKind(element.kind)) {
    return { ...named, leftOut: BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT };
  }
  const kind = source.kindOf(element.kind);
  if (kind?.lowerBedrock === undefined) {
    return kind?.bedrockLeftOut === undefined ? named : { ...named, leftOut: kind.bedrockLeftOut };
  }
  try {
    const lowering = await kind.lowerBedrock(element, {
      facts: addonFacts,
      target: source.target,
      bedrockId: bedrockIdentifier(element.id, addonFacts.identifiers).id,
      pictureOf,
      projectElement: (otherKind, id) =>
        elementsOf(source.project).find((other) => other.kind === otherKind && other.id === id),
    });
    return { ...named, lowering };
  } catch {
    return { ...named, leftOut: BEDROCK_LOWERING_FAILED };
  }
}

/**
 * The request for `bedrockExport:plan`, `build` or `previewElement` (with `element` added): every
 * element gathered, the pictures and sounds by path, the pack picture, the record and the
 * choices.
 *
 * @throws Error With main's sentence when the target has no Bedrock facts.
 */
export async function gatherRequest(
  source: BedrockGatherSource,
  platform: BedrockExportPlatform,
  choices: BedrockExportChoices = DEFAULT_CHOICES,
): Promise<BedrockExportRequest> {
  const { project } = source;
  const targetId = source.target.id;
  const addonFacts = await bedrockFacts(platform, targetId);
  const assets: string[] = [];
  let packPicture: string | undefined;
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      const path = `assets/${namespace.name}/${asset.path}`;
      if (asset.path === PACK_PICTURE) packPicture ??= path;
      if (CARRIED.test(asset.path)) assets.push(path);
    }
  }
  assets.sort();
  const known = new Set(assets);
  const pictureOf = (java: string): string | undefined => {
    const path = picturePath(java);
    if (path.startsWith('assets/minecraft/') || !known.has(path)) return undefined;
    return bedrockPictureName(path, addonFacts.identifiers);
  };
  const elements: BedrockAddonElement[] = [];
  for (const element of elementsOf(project)) {
    if (PACK_METADATA_KINDS.includes(element.kind)) continue;
    elements.push(await gatherElement(element, source, addonFacts, pictureOf));
  }
  const record = project.settings[BEDROCK_EXPORT_RECORD_SETTING];
  return {
    targetId,
    projectName: project.name,
    description: packDescription(project),
    elements,
    assets,
    ...(packPicture === undefined ? {} : { packPicture }),
    ...(record === undefined ? {} : { record }),
    output: choices.output,
    ...(choices.newUuids ? { newUuids: true } : {}),
    ...(choices.uuids === undefined ? {} : { uuids: { ...choices.uuids } }),
    ...(choices.version === undefined
      ? {}
      : { version: [choices.version[0], choices.version[1], choices.version[2]] }),
  };
}
