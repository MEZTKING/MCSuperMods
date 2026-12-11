/**
 * The state of **Export for Bedrock…** (ADR 0155 D1, D9, D12; B1312): the card's plan, asked of
 * main at once and again 300 ms after each edit or choice while the dialog is open (the latest
 * answer wins); the export, which gathers the mod again, passes the plan's UUIDs on a first
 * export or **New UUIDs** so the card and the add-on agree, and writes the record main returns
 * once, through the host; **Show in folder** and **Open in Minecraft** by the export's id.
 *
 * @packageDocumentation
 */

import type { BedrockAddonPlan } from '@msm/exporters/bedrock-addon';
import type { Json, Project } from '@msm/plugin-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BEDROCK_EXPORT_RECORD_SETTING,
  type BedrockExportBuildSuccess,
  type BedrockExportPlatform,
} from '../../../../shared/bedrock-export';
import { type BedrockExportChoices, type BedrockGatherSource, gatherRequest } from './gather';

/** How long the card waits after an edit or a choice before it asks again, in milliseconds. */
export const BEDROCK_CARD_DEBOUNCE_MS = 300;

/** The card's state. */
export type BedrockPlanState =
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'ready'; readonly plan: BedrockAddonPlan };

/** The export's state. */
export type BedrockBuildState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'exporting' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'done'; readonly answer: BedrockExportBuildSuccess };

/** Options of {@link useBedrockExport}. */
export interface UseBedrockExportOptions {
  /** The open mod and how to read its kinds; the card follows `source.project`. */
  readonly source: BedrockGatherSource;
  readonly platform: BedrockExportPlatform;
  readonly choices: BedrockExportChoices;
  /** Writes the record to the mod's settings after a successful export. */
  onRecord(record: Json): Promise<void> | void;
  /** After a successful export (the dialog puts its one-off choices back). */
  onExported?(): void;
}

/** What {@link useBedrockExport} gives the dialog. */
export interface BedrockExportState {
  readonly plan: BedrockPlanState;
  readonly build: BedrockBuildState;
  /** A refusal of **Show in folder** or **Open in Minecraft**, in words. */
  readonly openMessage: string | null;
  exportNow(): Promise<void>;
  showInFolder(): Promise<void>;
  openInMinecraft(): Promise<void>;
  /** Back to the card after an export, for another. */
  again(): void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The dialog's state; see the module comment. */
export function useBedrockExport(options: UseBedrockExportOptions): BedrockExportState {
  const { source, choices } = options;
  const project: Project = source.project;
  const latest = useRef(options);
  latest.current = options;
  const [plan, setPlan] = useState<BedrockPlanState>({ kind: 'checking' });
  const [build, setBuild] = useState<BedrockBuildState>({ kind: 'idle' });
  const [openMessage, setOpenMessage] = useState<string | null>(null);
  const planRef = useRef(plan);
  planRef.current = plan;
  const buildRef = useRef(build);
  buildRef.current = build;
  const first = useRef(true);
  const asked = useRef(0);

  useEffect(() => {
    const wait = first.current ? 0 : BEDROCK_CARD_DEBOUNCE_MS;
    first.current = false;
    const ask = ++asked.current;
    const timer = setTimeout(() => {
      const current = latest.current;
      const { output, newUuids, version } = choices;
      gatherRequest(current.source, current.platform, {
        output,
        newUuids,
        ...(version === undefined ? {} : { version }),
      })
        .then((request) => current.platform.plan(request))
        .then(
          (answer) => {
            if (ask !== asked.current) return;
            setPlan(
              answer.ok
                ? { kind: 'ready', plan: answer.plan }
                : { kind: 'failed', message: answer.message },
            );
          },
          (error: unknown) => {
            if (ask === asked.current) setPlan({ kind: 'failed', message: messageOf(error) });
          },
        );
    }, wait);
    return () => clearTimeout(timer);
    // The card follows the mod and the choices; the source's functions are read when asked.
  }, [project, choices]);

  const exportNow = useCallback(async () => {
    const current = latest.current;
    const shown = planRef.current.kind === 'ready' ? planRef.current.plan : undefined;
    const kept = current.source.project.settings[BEDROCK_EXPORT_RECORD_SETTING];
    // A new record (the first export, or New UUIDs) takes the card's UUIDs.
    const fresh = kept === undefined || current.choices.newUuids;
    const uuids = fresh ? shown?.record?.uuids : undefined;
    setOpenMessage(null);
    setBuild({ kind: 'exporting' });
    try {
      const request = await gatherRequest(current.source, current.platform, {
        ...current.choices,
        ...(uuids === undefined ? {} : { uuids }),
      });
      const answer = await current.platform.build(request);
      if (!answer.ok) {
        // Closing the save dialog is no failure: back to the card, nothing said.
        setBuild(
          answer.code === 'cancelled'
            ? { kind: 'idle' }
            : { kind: 'failed', message: answer.message },
        );
        return;
      }
      await current.onRecord(answer.recordJson);
      setBuild({ kind: 'done', answer });
      current.onExported?.();
    } catch (error) {
      setBuild({ kind: 'failed', message: messageOf(error) });
    }
  }, []);

  const open = useCallback(async (how: 'showInFolder' | 'openInMinecraft') => {
    const done = buildRef.current;
    if (done.kind !== 'done') return;
    setOpenMessage(null);
    try {
      const answer = await latest.current.platform[how]({ exportId: done.answer.exportId });
      if (!answer.ok) setOpenMessage(answer.message);
    } catch (error) {
      setOpenMessage(messageOf(error));
    }
  }, []);
  return {
    plan,
    build,
    openMessage,
    exportNow,
    showInFolder: () => open('showInFolder'),
    openInMinecraft: () => open('openInMinecraft'),
    again: () => {
      setOpenMessage(null);
      setBuild({ kind: 'idle' });
    },
  };
}
