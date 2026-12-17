/**
 * **Save as a template…**'s gathering (ADR 0161 D4; B1458): from the elements the user chose,
 * the pictures, sounds and models they use, the other things of the mod they need (each offered
 * with a tick: "The recipe uses Ruby, which is not in the template: include it?") and the things
 * that use them (offered unticked: a block's recipe and loot table), and the language lines that
 * name them. Pure: the bytes come through an injected reader.
 *
 * Uses are found by the mod's own ids written anywhere in a thing's data, values, keys and text
 * alike, not by the reference index alone, which misses about a third of them (B1450 KQ6): a
 * model's texture ids, ids in function and script text and in SNBT. A picture `textures/block/
 * ruby.png` is used by `ns:block/ruby`, a sound `sounds/ruby/chime.ogg` by `ns:ruby/chime`; a
 * picture's `.mcmeta` goes with it.
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Json, Project } from '@msm/core';
import { TEMPLATE_REFUSED_KINDS } from '@msm/core/template';
import type { ContentBundle } from '@msm/plugin-api';
import { displayNameOf } from '../session/plain-problems';
import { neededWords, usesWords } from './words';

const MINECRAFT = 'minecraft';
const LANG = 'minecraft:lang';
/** A namespaced id inside any text: `ns:path`, maybe after `#`. */
const TOKEN = /(?<![a-z0-9_.\-/])#?([a-z0-9_.-]+):([a-z0-9_.\-/]+)/g;

/** A file of the mod: its namespace and its path below `assets/<namespace>/`. */
export interface AssetRef {
  readonly namespace: string;
  readonly path: string;
}

/** One tick of the Save dialog: a thing of the mod the template may take with it. */
export interface GatherOffer {
  readonly element: ElementRef;
  /** The chosen (or taken) thing it is offered for. */
  readonly for: ElementRef;
  /** `needed`: a taken thing uses it; `uses`: it uses a taken thing. */
  readonly why: 'needed' | 'uses';
  /** The tick's sentence. */
  readonly sentence: string;
  /** Whether the tick starts ticked (things needed do, things that use one do not). */
  readonly ticked: boolean;
}

/** What {@link gatherTemplate} found. */
export interface TemplateGathering {
  /** The things the template takes, the chosen first, in the mod's order otherwise. */
  readonly elements: readonly Element[];
  /** The mod's files they use, sorted. */
  readonly assets: readonly AssetRef[];
  /** The ticks still to offer. */
  readonly offers: readonly GatherOffer[];
}

/** Every element of a project, namespace by namespace. */
export const projectElements = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

/** `kind id` of a thing, as the model keys things by. */
export const refKey = (ref: ElementRef): string => `${ref.kind} ${ref.id}`;

/** A kind in lower-case words from its id's last part (`minecraft:loot_table` reads "loot table"). */
export const kindWord = (kind: string): string =>
  (kind.split(/[:/]/).pop() ?? kind).replace(/_/g, ' ');

/** Every string of a JSON value, keys included. */
export function stringsOf(value: Json, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsOf(item, out);
  else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      out.push(key);
      stringsOf(item as Json, out);
    }
  }
  return out;
}

/** The mod's own ids a thing names (`ns:path`, namespaces other than Minecraft's). */
export function ownTokens(element: Element, own: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const text of stringsOf(element.data)) {
    for (const match of text.matchAll(TOKEN)) {
      if (own.has(match[1] as string)) out.add(`${match[1]}:${match[2]}`);
    }
  }
  return out;
}

/**
 * The id a file is named by: its namespace and its path without the first folder and without
 * its extension (`textures/block/ruby.png` and its `.png.mcmeta` are `ns:block/ruby`).
 */
export function assetId(asset: AssetRef): string {
  const rest = asset.path.slice(asset.path.indexOf('/') + 1);
  return `${asset.namespace}:${rest.replace(/(\.png)?\.[a-z0-9]+$/, '')}`;
}

/** The project's own namespaces (all but Minecraft's). */
export const ownNamespaces = (project: Project): Set<string> =>
  new Set(project.namespaces.map((entry) => entry.name).filter((name) => name !== MINECRAFT));

/**
 * Gathers a template from the chosen things and the offers the user ticked.
 *
 * @param project - The open mod.
 * @param chosen - The things the user chose.
 * @param ticked - The offers the user ticked, by {@link refKey}.
 */
export function gatherTemplate(
  project: Project,
  chosen: readonly ElementRef[],
  ticked: ReadonlySet<string> = new Set(),
): TemplateGathering {
  const own = ownNamespaces(project);
  const all = projectElements(project).filter(
    (element) => !TEMPLATE_REFUSED_KINDS.includes(element.kind) && element.kind !== LANG,
  );
  const byId = new Map<string, Element[]>();
  for (const element of all) byId.set(element.id, [...(byId.get(element.id) ?? []), element]);
  const taken = new Map<string, Element>();
  const offers = new Map<string, GatherOffer>();
  const tokens = new Map<string, Set<string>>();
  const tokensOf = (element: Element): Set<string> => {
    const key = refKey(element);
    const found = tokens.get(key) ?? ownTokens(element, own);
    tokens.set(key, found);
    return found;
  };
  const wanted = [...chosen.map(refKey), ...ticked];
  // Things taken, and what they need, until nothing new is ticked.
  for (let queue = wanted; queue.length > 0; ) {
    const next: string[] = [];
    for (const key of queue) {
      const element = all.find((each) => refKey(each) === key);
      if (element === undefined || taken.has(key)) continue;
      taken.set(key, element);
      offers.delete(key);
      for (const token of tokensOf(element)) {
        for (const needed of byId.get(token) ?? []) {
          const neededKey = refKey(needed);
          if (taken.has(neededKey) || needed === element) continue;
          if (ticked.has(neededKey)) next.push(neededKey);
          else if (!offers.has(neededKey) || offers.get(neededKey)?.why === 'uses') {
            offers.set(neededKey, {
              element: { id: needed.id, kind: needed.kind },
              for: { id: element.id, kind: element.kind },
              why: 'needed',
              sentence: neededWords(kindWord(element.kind), displayNameOf(needed)),
              ticked: true,
            });
          }
        }
      }
    }
    queue = next;
  }
  for (const element of all) {
    const key = refKey(element);
    if (taken.has(key) || offers.has(key)) continue;
    const mine = tokensOf(element);
    const used = [...taken.values()].find((each) => mine.has(each.id));
    if (used === undefined) continue;
    offers.set(key, {
      element: { id: element.id, kind: element.kind },
      for: { id: used.id, kind: used.kind },
      why: 'uses',
      sentence: usesWords(kindWord(element.kind), displayNameOf(element), displayNameOf(used)),
      ticked: false,
    });
  }

  const elements = [...taken.values()];
  const named = new Set<string>();
  for (const element of elements) for (const token of tokensOf(element)) named.add(token);
  const assets: AssetRef[] = [];
  for (const namespace of project.namespaces) {
    if (!own.has(namespace.name)) continue;
    for (const asset of namespace.assets) {
      const ref = { namespace: namespace.name, path: asset.path };
      if (named.has(assetId(ref))) assets.push(ref);
    }
  }
  // The language lines that name a taken thing (`block.ns.ruby`, `item.ns.ruby.lore`).
  const dotted = elements.map((element) => `.${element.id.replace(/[:/]/g, '.')}`);
  for (const lang of projectElements(project)) {
    if (lang.kind !== LANG || typeof lang.data !== 'object' || lang.data === null) continue;
    const lines = Object.entries(lang.data as Record<string, Json>).filter(([key]) =>
      dotted.some((part) => key.endsWith(part) || key.includes(`${part}.`)),
    );
    if (lines.length > 0) elements.push({ ...lang, data: Object.fromEntries(lines) });
  }
  assets.sort((a, b) => `${a.namespace}/${a.path}`.localeCompare(`${b.namespace}/${b.path}`));
  return { elements, assets, offers: [...offers.values()] };
}

/**
 * Gathers with every offer that starts ticked taken (the dialog's first state).
 *
 * @param project - The open mod.
 * @param chosen - The things the user chose.
 */
export function gatherWithDefaults(
  project: Project,
  chosen: readonly ElementRef[],
): TemplateGathering {
  const ticked = new Set<string>();
  for (;;) {
    const gathering = gatherTemplate(project, chosen, ticked);
    const more = gathering.offers.filter((offer) => offer.ticked);
    if (more.length === 0) return gathering;
    for (const offer of more) ticked.add(refKey(offer.element));
  }
}

/**
 * The gathering as a bundle with the files' bytes, in the mod's own names (placeholders are
 * written by the check, `check.ts`).
 *
 * @param gathering - What {@link gatherTemplate} found.
 * @param readAsset - Reads a file of the mod.
 */
export async function templateBundle(
  gathering: TemplateGathering,
  readAsset: (namespace: string, path: string) => Promise<Uint8Array>,
): Promise<ContentBundle> {
  return {
    elements: gathering.elements.map((element) => ({
      id: element.id,
      kind: element.kind,
      data: structuredClone(element.data),
      ...(element.meta.notes === undefined ? {} : { notes: element.meta.notes }),
      ...(element.meta.tags === undefined ? {} : { tags: [...element.meta.tags] }),
    })),
    assets: await Promise.all(
      gathering.assets.map(async (asset) => ({
        ...asset,
        bytes: await readAsset(asset.namespace, asset.path),
      })),
    ),
  };
}
