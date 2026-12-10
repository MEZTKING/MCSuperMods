/**
 * Reads Minecraft's own language files for **Minecraft's lines** and the Sounds Studio's subtitles
 * (ADR 0150 D2, D5; B1227): from the user's own game when asked, through the reader of B1221
 * (`minecraft:readFiles`), English from the jar and the other languages from the asset store.
 * The parsed lines of the last few languages are kept for this run's memory only; nothing is
 * cached on disk, written into the project or sent anywhere.
 *
 * The source is the {@link MinecraftLanguageContext} where one is given (tests, a host), else the
 * open project's target and the window's bridge.
 *
 * @packageDocumentation
 */

import { targetFacts } from '@msm/targets';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useUiStore } from '../../store/ui-store';
import { minecraftLanguagePaths, parseLanguage } from './lines-model';

/** Reads some of Minecraft's files by the reader's paths; a missing or unreadable one is `null`. */
export type ReadMinecraftFiles = (
  paths: readonly string[],
) => Promise<ReadonlyMap<string, Uint8Array | null>>;

/** Where Minecraft's language files are read from. */
export interface MinecraftLanguageSource {
  /** What the read lines are kept by (the Minecraft version). */
  readonly version: string;
  /** The target's folder record for languages (`folders.resource.lang`). */
  readonly langFolder: string;
  readonly read: ReadMinecraftFiles;
}

/** A host's (or a test's) own source; `null` for the open project's. */
export const MinecraftLanguageContext = createContext<MinecraftLanguageSource | null>(null);

/** The window's bridge reader of `mcVersion`, or `null` where there is none. */
function bridgeReader(mcVersion: string): ReadMinecraftFiles | null {
  const read = (typeof window === 'undefined' ? undefined : (window as Partial<Window>).msm)
    ?.minecraft?.readFiles;
  if (read === undefined) return null;
  return async (paths) => {
    const out = new Map<string, Uint8Array | null>();
    const answers = await read(mcVersion, paths).catch(() => []);
    for (const answer of answers) out.set(answer.path, answer.ok ? answer.bytes : null);
    return out;
  };
}

/** The source of the open project's target, or `null` without a project, target or bridge. */
export function useMinecraftLanguageSource(): MinecraftLanguageSource | null {
  const given = useContext(MinecraftLanguageContext);
  const targetId = useUiStore((state) => state.snapshot?.project?.targets[0] ?? null);
  return useMemo(() => {
    if (given !== null) return given;
    if (targetId === null) return null;
    const facts = targetFacts(targetId);
    if (facts === undefined) return null;
    const read = bridgeReader(facts.mcVersion);
    return read === null
      ? null
      : { version: facts.mcVersion, langFolder: facts.folders.resource.lang, read };
  }, [given, targetId]);
}

/** The languages kept for the run (the last few asked for), by version and code. */
const held = new Map<string, Promise<Record<string, string> | null>>();
const MOST_HELD = 3;

/** Forgets the kept lines (tests). */
export function forgetMinecraftLanguages(): void {
  held.clear();
}

/** Minecraft's lines of language `code`, or `null` when the user's game does not give them. */
export function loadMinecraftLanguage(
  source: MinecraftLanguageSource,
  code: string,
): Promise<Record<string, string> | null> {
  const key = `${source.version}\u0000${code}`;
  const kept = held.get(key);
  if (kept !== undefined) {
    // The newest asked for stays longest.
    held.delete(key);
    held.set(key, kept);
    return kept;
  }
  const paths = minecraftLanguagePaths(code, source.langFolder);
  const pending = source.read(paths).then(
    (files) => {
      for (const path of paths) {
        const lines = parseLanguage(files.get(path) ?? null);
        if (lines !== null) return lines;
      }
      return null;
    },
    () => null,
  );
  held.set(key, pending);
  // Not found (the game not set up yet): ask again next time.
  void pending.then((lines) => {
    if (lines === null && held.get(key) === pending) held.delete(key);
  });
  while (held.size > MOST_HELD) {
    const oldest = held.keys().next().value as string;
    held.delete(oldest);
  }
  return pending;
}

/** What {@link useMinecraftLanguage} answers. */
export type MinecraftLanguageState =
  | { readonly state: 'loading' }
  | { readonly state: 'not-set-up' }
  | { readonly state: 'ready'; readonly lines: Readonly<Record<string, string>> };

/** Minecraft's lines of `code` from the open project's game (or the given source). */
export function useMinecraftLanguage(code: string | null): MinecraftLanguageState {
  const source = useMinecraftLanguageSource();
  const [state, setState] = useState<MinecraftLanguageState>({ state: 'loading' });
  useEffect(() => {
    if (source === null || code === null) {
      setState({ state: 'not-set-up' });
      return;
    }
    let live = true;
    setState({ state: 'loading' });
    void loadMinecraftLanguage(source, code).then((lines) => {
      if (live) setState(lines === null ? { state: 'not-set-up' } : { state: 'ready', lines });
    });
    return () => {
      live = false;
    };
  }, [source, code]);
  return state;
}
