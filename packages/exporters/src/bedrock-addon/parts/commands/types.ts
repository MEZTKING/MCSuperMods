/**
 * The command translator's own types (ADR 0155 D13). Owner: B1309.
 */

import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockLeftOutReason,
  BedrockRef,
  Json,
} from '@msm/plugin-api';

/** Why a line, or a part of one, does not carry: a reason code and one plain sentence. */
export interface Fail {
  reason: BedrockLeftOutReason;
  words: string;
}

/** A resolved reference, or why it has none (the assembler's resolver, ADR 0155 D4). */
export type CommandRefAnswer = { ok: true; value: Json } | ({ ok: false } & Fail);

/** The assembler's resolver of {@link BedrockRef}s. */
export type CommandResolve = (ref: BedrockRef) => CommandRefAnswer;

/** What the rewrites read beside the line. */
export interface CommandContext {
  facts: BedrockAddonFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  resolve: CommandResolve;
  /** The functions the line runs or schedules, by Java id, collected as it is read. */
  calls: string[];
}

/** One word of a line and where it starts. */
export interface Token {
  text: string;
  start: number;
}
