/**
 * What the Bedrock Studios ask of the window (ADR 0160 D4, B1438): the session's edits of Bedrock
 * extras (the window's session, registered by `main.tsx` through `bring-in/credit.ts`, as the
 * Bedrock marks read it) and the paired Bedrock version's component facts, asked of main
 * (`bedrockExport:facts`) and never bundled here. A test passes its own.
 *
 * @packageDocumentation
 */

import type { Json, ResourceLocation } from '@msm/core';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import type { BedrockExportPlatform } from '../../../../shared/bedrock-export';
import type { BedrockPlanSession } from '../../bedrock-project/plan-store';
import { creditSession } from '../../bring-in/credit';
import { bedrockFacts } from '../../components/bedrock-export/gather';
import { EXTRAS_KIND } from './extras-model';

/** The edits the Bedrock only section makes, each one undo step (typing coalesced). */
export interface ExtrasWriter {
  /** Adds extras `id` holding `data`, without opening it. */
  add(id: ResourceLocation, data: Json): void;
  /** Sets one value in extras `id`'s data; the same `coalesce` key merges typing. */
  set(id: ResourceLocation, pointer: string, value: Json, coalesce?: string): void;
  /** Takes extras `id` out of the mod. */
  remove(id: ResourceLocation): void;
}

/** The session's methods the writer uses. */
interface WriterSession {
  addElement(input: { id: ResourceLocation; kind: string; data?: Json }): void;
  setElementValue(
    id: ResourceLocation,
    pointer: string,
    value: Json | undefined,
    options?: { coalesce?: string; kind?: string },
  ): void;
  removeElement(id: ResourceLocation, options?: { kind?: string }): void;
}

/** The window's session, or `null` (a test, a preview). */
export function windowSession(): (WriterSession & BedrockPlanSession) | null {
  return creditSession() as unknown as (WriterSession & BedrockPlanSession) | null;
}

/** A writer over a session's own edits. */
export function sessionWriter(session: WriterSession): ExtrasWriter {
  return {
    add: (id, data) => session.addElement({ id, kind: EXTRAS_KIND, data }),
    set: (id, pointer, value, coalesce) =>
      session.setElementValue(id, pointer, value, {
        kind: EXTRAS_KIND,
        ...(coalesce === undefined ? {} : { coalesce }),
      }),
    remove: (id) => session.removeElement(id, { kind: EXTRAS_KIND }),
  };
}

/** The writer over the window's session, or `null` where there is none. */
export function windowWriter(): ExtrasWriter | null {
  const session = windowSession();
  return session === null ? null : sessionWriter(session);
}

/** Reads the add-on facts of a target. */
export type FactsReader = (targetId: string) => Promise<BedrockAddonFacts>;

/** The facts from main, or a reader that refuses where the window has no channel. */
export function windowFacts(): FactsReader {
  const platform = (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm
    ?.bedrockExport;
  return (targetId) =>
    platform === undefined
      ? Promise.reject(new Error('No Bedrock facts here.'))
      : bedrockFacts(platform, targetId);
}

/**
 * The add-on facts of `targetId`: `undefined` while they come, `null` when they could not be
 * read (the section still edits, without the list of names).
 */
export function useAddonFacts(
  targetId: string,
  read: FactsReader,
): BedrockAddonFacts | null | undefined {
  const [state, setState] = useState<{ id: string; facts: BedrockAddonFacts | null }>();
  useEffect(() => {
    let live = true;
    read(targetId).then(
      (facts) => live && setState({ id: targetId, facts }),
      () => live && setState({ id: targetId, facts: null }),
    );
    return () => {
      live = false;
    };
  }, [targetId, read]);
  return state?.id === targetId ? state.facts : undefined;
}
