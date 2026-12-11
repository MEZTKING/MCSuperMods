/**
 * The Tag Studio's change of one of Minecraft's tags (ADR 0150 D3, D6; B1228): Minecraft's own
 * entries read from the user's game when the Studio opens (through the reader of B1221, never
 * cached on disk or written anywhere but the user's change), and the change worked out from what
 * the user keeps and adds by `copy-model.ts`'s `tagChange`: the user's additions without `replace`
 * while every entry of Minecraft's stays, else the whole list with `replace: true`, which the game
 * reads as taking the place of Minecraft's list and of every lower pack's, a mod's included
 * (spike S5).
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import { targetFacts } from '@msm/targets';
import { createContext, useContext, useEffect, useState } from 'react';
import { tagChange, tagValueId } from '../../minecraft-files/copy-model';
import { useUiStore } from '../../store/ui-store';

/** Reads one of Minecraft's files by its pack path; `null` when the game does not have it. */
export type ReadMinecraftFile = (packPath: string) => Promise<Uint8Array | null>;

/** Where Minecraft's tags are read from: a host's or a test's own, else the window's bridge. */
export interface MinecraftTagSource {
  /** The target's folder record for tags (`folders.data.tags`). */
  readonly tagsFolder: string;
  readonly read: ReadMinecraftFile;
}

/** A host's (or a test's) source; `null` for the open project's. */
export const MinecraftTagContext = createContext<MinecraftTagSource | null>(null);

/**
 * The window's source for a target: one object per target id for the run, so the Studio's read
 * keeps its identity between renders (a new function each render started the read again on
 * every render, and Minecraft's entries never arrived).
 */
const windowSources = new Map<string, MinecraftTagSource | null>();

function windowSourceOf(targetId: string): MinecraftTagSource | null {
  const known = windowSources.get(targetId);
  if (known !== undefined) return known;
  const facts = targetFacts(targetId);
  const read = (typeof window === 'undefined' ? undefined : (window as Partial<Window>).msm)
    ?.minecraft?.readFiles;
  const source: MinecraftTagSource | null =
    facts === undefined || read === undefined
      ? null
      : {
          tagsFolder: facts.folders.data.tags,
          read: async (packPath) => {
            const [answer] = await read(facts.mcVersion, [packPath]).catch(() => []);
            return answer?.ok === true ? answer.bytes : null;
          },
        };
  if (source !== null) windowSources.set(targetId, source);
  return source;
}

/** The open project's source, or `null` without a target or the bridge. */
function useTagSource(): MinecraftTagSource | null {
  const given = useContext(MinecraftTagContext);
  const targetId = useUiStore((state) => state.snapshot?.project?.targets[0] ?? null);
  if (given !== null) return given;
  if (targetId === null) return null;
  return windowSourceOf(targetId);
}

/** The pack path of a tag element (`data/minecraft/tags/block/logs.json`). */
export function tagPackPath(element: Pick<Element, 'id' | 'kind'>, tagsFolder: string): string {
  const colon = element.id.indexOf(':');
  const registry = element.kind.slice(element.kind.indexOf('/') + 1);
  return `data/${element.id.slice(0, colon)}/${tagsFolder}/${registry}/${element.id.slice(colon + 1)}.json`;
}

/** Minecraft's tag of a change: `loading`, `none` (not a change, or not readable), or its values. */
export type MinecraftTag =
  | { readonly state: 'loading' }
  | { readonly state: 'none' }
  | { readonly state: 'ready'; readonly values: readonly Json[] };

/** Minecraft's own tag that `element` changes, when it is in the `minecraft` namespace. */
export function useMinecraftTag(element: Pick<Element, 'id' | 'kind'> | undefined): MinecraftTag {
  const source = useTagSource();
  const isChange = element?.id.startsWith('minecraft:') === true;
  const path =
    isChange && element !== undefined && source !== null
      ? tagPackPath(element, source.tagsFolder)
      : null;
  const [tag, setTag] = useState<MinecraftTag>({ state: path === null ? 'none' : 'loading' });
  const read = source?.read;
  useEffect(() => {
    if (path === null || read === undefined) {
      setTag({ state: 'none' });
      return undefined;
    }
    let live = true;
    setTag({ state: 'loading' });
    read(path).then(
      (bytes) => {
        if (!live) return;
        let data: unknown = null;
        try {
          data = bytes === null ? null : JSON.parse(new TextDecoder().decode(bytes));
        } catch {
          data = null;
        }
        const values = (data as { values?: unknown } | null)?.values;
        setTag(
          Array.isArray(values) ? { state: 'ready', values: values as Json[] } : { state: 'none' },
        );
      },
      () => {
        if (live) setTag({ state: 'none' });
      },
    );
    return () => {
      live = false;
    };
  }, [path, read]);
  return tag;
}

/** A change seen as Minecraft's entries kept or taken out, and the user's additions. */
export interface TagChangeParts {
  /** Minecraft's entries, in its order, with whether the change keeps each. */
  readonly minecraft: readonly {
    readonly id: string;
    readonly value: Json;
    readonly kept: boolean;
  }[];
  /** The user's own entries (not in Minecraft's list), as written. */
  readonly added: readonly Json[];
  /** Whether the change takes the place of Minecraft's list (some of it taken out). */
  readonly replaces: boolean;
}

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The parts of a change `data` of Minecraft's list `minecraftValues`. */
export function tagChangeParts(minecraftValues: readonly Json[], data: Json): TagChangeParts {
  const values = isObject(data) && Array.isArray(data.values) ? data.values : [];
  const replaces = isObject(data) && data.replace === true;
  const theirs = new Set(minecraftValues.map(tagValueId));
  const ours = new Set(values.map(tagValueId));
  return {
    minecraft: minecraftValues.map((value) => {
      const id = tagValueId(value);
      return { id, value, kept: !replaces || ours.has(id) };
    }),
    added: values.filter((value) => !theirs.has(tagValueId(value))),
    replaces,
  };
}

/** The change's data from Minecraft's entries kept and the user's additions (`tagChange`). */
export function changeData(
  minecraftValues: readonly Json[],
  kept: ReadonlySet<string>,
  added: readonly Json[],
): Json {
  const wanted = [...minecraftValues.filter((value) => kept.has(tagValueId(value))), ...added];
  return tagChange(minecraftValues, wanted).data;
}

/** The sentence of a change that takes some of Minecraft's entries out (S5). */
export const TAG_REPLACES_WORDS =
  'You took some of Minecraft’s entries out, so your list takes the place of Minecraft’s: what other mods add to it goes too.';

/** The sentence of a change that only adds. */
export const TAG_ADDS_WORDS =
  'Your entries are added to Minecraft’s list, and what other mods add to it stays.';
