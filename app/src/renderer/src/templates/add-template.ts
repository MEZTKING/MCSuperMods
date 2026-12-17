/**
 * Adding a template to the open mod (ADR 0161 D4, D7; B1458), as **one undo step** through the
 * session's `applyChangeset`, after a point of the mod as it was (ADR 0153 D3):
 *
 * - the placeholders replaced with the mod's namespace and the name the user chose;
 * - things that do not fit the mod's version left out, each named in one sentence (`check.ts`'
 *   four steps);
 * - a name the mod already has, in a space the thing's meets (ADR 0156, Add to my open mod's
 *   clash rule), renamed as Add to my open mod numbers it (`ruby`, `ruby_2`, `ruby_3`), and every
 *   use of it in the template rewritten with it: ids, the dotted language keys (`block.ns.ruby`)
 *   and the pictures' paths, by the same textual rule the placeholders follow (B1450 KQ6), so the
 *   uses the reference index misses move too; a picture the mod already has byte for byte is not
 *   written twice, one that differs is renamed the same way;
 * - language lines, tags and sounds the mod already has merged (nothing of the mod's changed);
 * - a CC BY 4.0 template's maker written once into the mod's **Credit** (ADR 0151 D13, the
 *   source records in `settings['msm.source']`).
 *
 * {@link planTemplateAdd} says all of it without changing anything (the card); {@link addTemplate}
 * applies it.
 *
 * @packageDocumentation
 */

import { type ElementRef, type Json, type Project, utf8 } from '@msm/core';
import {
  fromPlaceholders,
  type TemplateEntry,
  TemplateFormatError,
  type TemplatePackage,
} from '@msm/core/template';
import type { ContentBundle, TargetFacts } from '@msm/plugin-api';
import {
  type BringInSessionHost,
  meets,
  sourceListWith,
  sourceRecordsOf,
} from '../bring-in/add-to-mod';
import { SOURCE_SETTING, type SourceRecord } from '../bring-in/source-record';
import type { ChangeItem } from '../changeset/changeset';
import { freePath } from '../minecraft-files/copy-model';
import { isMergeableKind, mergeShared, SOUNDS_KIND } from '../session/element-defaults';
import { displayNameOf } from '../session/plain-problems';
import { type TemplateFitPorts, type TemplateMisfit, templateFit } from './check';
import { assetId, projectElements, refKey } from './gather';
import {
  addTemplateLabel,
  addTemplatePointLabel,
  formatWords,
  renamedWords,
  TEMPLATE_WORDS,
} from './words';

/** What adding a template needs of the session (`ProjectSession` is one). */
export type TemplateSessionHost = Pick<
  BringInSessionHost,
  'snapshot' | 'registry' | 'readAsset' | 'applyChangeset'
>;

/** What {@link addTemplate} is given. */
export interface AddTemplateRequest {
  /** The package read back (`readTemplateEntries`), placeholders not yet replaced. */
  readonly template: TemplatePackage;
  /** The name the user chose (lower case letters, digits, `_` and `-`). */
  readonly name: string;
  /** The mod's namespace; by default its first own one. */
  readonly namespace?: string;
  /** The mod's versions. */
  readonly targets: readonly TargetFacts[];
  readonly fit: TemplateFitPorts;
  /** The package's fingerprint for the credit ({@link templateSha512}). */
  readonly sha512: string;
  /** The clock of the credit's date. */
  readonly now?: () => string;
}

/** What adding would do, or did. */
export interface TemplateAddPlan {
  readonly namespace: string;
  /** The change items: things created and merged, files written. */
  readonly items: readonly ChangeItem[];
  readonly added: readonly ElementRef[];
  readonly merged: readonly ElementRef[];
  /** Names the mod already had, with their new names and a sentence each. */
  readonly renamed: readonly {
    readonly from: string;
    readonly to: string;
    readonly sentence: string;
  }[];
  /** Things that do not fit the mod's version, with a sentence each. */
  readonly leftOut: readonly TemplateMisfit[];
  /** Files the mod already has byte for byte, not written again. */
  readonly filesKept: readonly string[];
  /** Things of another namespace (Minecraft's) the mod already has: the mod's own are kept. */
  readonly keptMine: readonly ElementRef[];
  /** The credit to write, or `null` (not CC BY, or already credited). */
  readonly credit: SourceRecord | null;
}

const CC_BY = 'CC-BY-4.0';

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The package's fingerprint, SHA-512 over its entries in order (paths, sizes and bytes): the
 * same template gives the same one, so its credit is written once.
 */
export async function templateSha512(entries: readonly TemplateEntry[]): Promise<string> {
  const parts = entries.flatMap((entry) => [
    utf8.encode(`${entry.path}\n${entry.bytes.byteLength}\n`),
    entry.bytes,
  ]);
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', all));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Rewrites every use of `from` (`ns:path`, and `ns.path` in dotted keys) as `to`. */
function renamer(from: string, to: string): (text: string) => string {
  const dot = (id: string) => id.replace(/[:/]/g, '.');
  const pattern = new RegExp(
    `(?<![a-z0-9_.\\-/])${escapeRegExp(from)}(?![a-z0-9_.\\-/])|(?<![a-z0-9_\\-])${escapeRegExp(dot(from))}(?![a-z0-9_\\-])`,
    'g',
  );
  return (text) => text.replace(pattern, (match) => (match.includes(':') ? to : dot(to)));
}

function mapStrings(value: Json, map: (text: string) => string): Json {
  if (typeof value === 'string') return map(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, map));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [map(key), mapStrings(item as Json, map)]),
    );
  }
  return value;
}

const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean =>
  a.byteLength === b.byteLength && a.every((byte, i) => byte === b[i]);

/**
 * What adding the template would do, nothing changed.
 *
 * @throws Error In words, when no mod is open or the template cannot take the name.
 */
export async function planTemplateAdd(
  host: TemplateSessionHost,
  request: AddTemplateRequest,
): Promise<TemplateAddPlan> {
  const project = host.snapshot.project;
  if (project === null) throw new Error(TEMPLATE_WORDS.noMod);
  const namespace =
    request.namespace ?? project.namespaces.find((entry) => entry.name !== 'minecraft')?.name;
  if (namespace === undefined) throw new Error(TEMPLATE_WORDS.noNamespace);
  let bundle: ContentBundle;
  try {
    bundle = fromPlaceholders(request.template.bundle, namespace, request.name);
  } catch (error) {
    if (error instanceof TemplateFormatError) throw new Error(formatWords(error.message));
    throw error;
  }
  const { manifest } = request.template;
  const leftOut = await templateFit(bundle, manifest.targets, request.targets, request.fit);
  const out = new Set(leftOut.map((misfit) => refKey(misfit.element)));
  let elements = bundle.elements.filter((entry) => !out.has(refKey(entry)));
  let assets = [...bundle.assets];

  // The names the mod already has: a thing's, in a space its kind meets, or a file's with
  // other bytes. Only the mod's own namespace is renamed; Minecraft's and others' stay.
  const spaces = (kind: string) => host.registry.idSpacesFor(kind);
  const mine = projectElements(project);
  const mergeable = (kind: string) => isMergeableKind(kind) || kind === SOUNDS_KIND;
  const heldOf = (entry: { id: string; kind: string }) =>
    mine.find((each) => each.id === entry.id && meets(spaces, entry.kind, each));
  const modFiles = new Map<string, Set<string>>();
  for (const space of project.namespaces) {
    modFiles.set(space.name, new Set(space.assets.map((asset) => asset.path)));
  }
  const clashing = new Set<string>();
  for (const entry of elements) {
    const held = heldOf(entry);
    if (held !== undefined && !(held.kind === entry.kind && mergeable(entry.kind))) {
      clashing.add(entry.id);
    }
  }
  const filesKept: string[] = [];
  const same = new Set<string>();
  for (const asset of assets) {
    if (modFiles.get(asset.namespace)?.has(asset.path) !== true) continue;
    const key = `${asset.namespace}/${asset.path}`;
    if (bytesEqual(await host.readAsset(asset.namespace, asset.path), asset.bytes)) same.add(key);
    else clashing.add(assetId(asset));
  }
  const used = new Set<string>([
    ...mine.map((each) => each.id as string),
    ...project.namespaces.flatMap((space) =>
      space.assets.map((asset) => assetId({ namespace: space.name, path: asset.path })),
    ),
    ...elements.map((entry) => entry.id as string),
    ...assets.map(assetId),
  ]);
  const renamed: { from: string; to: string; sentence: string }[] = [];
  for (const from of [...clashing].sort()) {
    if (!from.startsWith(`${namespace}:`)) continue;
    const path = from.slice(namespace.length + 1);
    const to = `${namespace}:${freePath(path, (each) => used.has(`${namespace}:${each}`))}`;
    used.add(to);
    const rename = renamer(from, to);
    const named = elements.find((entry) => entry.id === from);
    renamed.push({
      from,
      to,
      sentence: renamedWords(
        named === undefined ? from : displayNameOf(named as never),
        to.slice(namespace.length + 1),
      ),
    });
    elements = elements.map((entry) => ({
      ...entry,
      id: rename(entry.id) as typeof entry.id,
      data: mapStrings(entry.data, rename),
    }));
    assets = assets.map((asset) => {
      if (asset.namespace !== namespace) return asset;
      const own = assetId(asset) === from;
      const folder = asset.path.slice(0, asset.path.indexOf('/') + 1);
      const path = own
        ? `${folder}${to.slice(namespace.length + 1)}${asset.path.slice(folder.length + from.length - namespace.length - 1)}`
        : asset.path;
      const text = /\.(json|mcmeta)$/.test(asset.path);
      return {
        ...asset,
        path,
        bytes: text ? utf8.encode(rename(new TextDecoder().decode(asset.bytes))) : asset.bytes,
      };
    });
  }

  const items: ChangeItem[] = [];
  const added: ElementRef[] = [];
  const merged: ElementRef[] = [];
  const keptMine: ElementRef[] = [];
  const item = (fields: Omit<ChangeItem, 'itemId' | 'accepted' | 'problems'>): ChangeItem => ({
    itemId: `template-${items.length + 1}`,
    accepted: true,
    problems: [],
    ...fields,
  });
  for (const entry of elements) {
    const held = heldOf(entry);
    const ref = { id: entry.id, kind: entry.kind };
    if (held !== undefined) {
      if (held.kind !== entry.kind || !mergeable(entry.kind)) {
        keptMine.push(ref);
        continue;
      }
      const data = mergeShared(
        isMergeableKind(entry.kind) ? entry.kind : 'minecraft:lang',
        held.data,
        entry.data,
      );
      if (JSON.stringify(data) !== JSON.stringify(held.data)) {
        items.push(
          item({
            op: 'update',
            elementId: held.id,
            kind: held.kind,
            before: held.data,
            after: data,
          }),
        );
      }
      merged.push(ref);
      continue;
    }
    items.push(
      item({
        op: 'create',
        elementId: entry.id,
        kind: entry.kind,
        after: structuredClone(entry.data),
        ...(entry.notes === undefined && entry.tags === undefined
          ? {}
          : {
              meta: {
                ...(entry.notes === undefined ? {} : { notes: entry.notes }),
                ...(entry.tags === undefined ? {} : { tags: [...entry.tags] }),
              },
            }),
      }),
    );
    added.push(ref);
  }
  for (const asset of assets) {
    const key = `${asset.namespace}/${asset.path}`;
    if (same.has(key)) filesKept.push(key);
    else if (modFiles.get(asset.namespace)?.has(asset.path) !== true) {
      items.push(item({ op: 'asset', asset: { ...asset } }));
    }
  }

  const credited = sourceRecordsOf(project.settings).some((each) => each.sha512 === request.sha512);
  const credit: SourceRecord | null =
    manifest.licence !== CC_BY || credited
      ? null
      : {
          name: manifest.title,
          authors: [manifest.author],
          licence: {
            id: CC_BY,
            name: 'Creative Commons Attribution 4.0 International',
            url: 'https://creativecommons.org/licenses/by/4.0/',
          },
          version: manifest.version,
          sha512: request.sha512,
          fileName: `${manifest.id}-${manifest.version}.msmtemplate`,
          kind: 'template',
          broughtIn: (request.now ?? (() => new Date().toISOString()))(),
        };
  return { namespace, items, added, merged, renamed, leftOut, filesKept, keptMine, credit };
}

/**
 * Adds the template to the open mod as one undo step (Undo takes all of it out, the credit
 * with it), after a point named "Before adding <title>".
 *
 * @throws Error In words, as {@link planTemplateAdd}.
 */
export async function addTemplate(
  host: TemplateSessionHost,
  request: AddTemplateRequest,
): Promise<TemplateAddPlan & { readonly applied: number }> {
  const plan = await planTemplateAdd(host, request);
  const project = host.snapshot.project as Project;
  const { title } = request.template.manifest;
  const result = await host.applyChangeset(plan.items, addTemplateLabel(title), {
    history: { before: addTemplatePointLabel(title) },
    ...(plan.credit === null
      ? {}
      : { settings: { [SOURCE_SETTING]: sourceListWith(project.settings, plan.credit) } }),
  });
  return { ...plan, applied: result.applied.length };
}
