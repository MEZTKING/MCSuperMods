/**
 * What a mob's lowering leaves out, in words (ADR 0155 D10: nothing dropped, changed or renamed
 * silently): one sentence a part, the why by the reason unless a lowering says more. The report
 * already writes the part before it, under "Goes with changes" (`- <part>: <Why>.`), so the
 * words are the why alone. Small helpers shared by `mobs.ts` and `spawn-rules.ts`, kept short for the
 * lazy chunk's size.
 */
import type {
  BedrockLeftOut,
  BedrockLeftOutReason,
  BedrockLowering,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';

/** Why a part is left out, by its reason, when the lowering says nothing more. */
const WHY: Partial<Record<BedrockLeftOutReason, string>> = {
  'java-only': 'it stays Java-only',
  'missing-name': 'Bedrock has no name for it',
  'no-component': 'Bedrock is not given it',
  'no-runtime': "Bedrock does not run MSM's mod",
  'no-twin': 'Bedrock has no behaviour like it',
  'not-checked': 'MSM has not checked its Bedrock name yet',
  'not-yet': 'Export to Bedrock does not write it yet',
};

/** A why as a sentence of its own: a capital first letter and a full stop. */
const sentence = (why: string): string => `${why.charAt(0).toUpperCase()}${why.slice(1)}.`;

/**
 * Notes a part left out, with its reason, if the reason's own words are not enough why, and where
 * it is in the element's data (a JSON pointer, ADR 0160 D6).
 */
export type Note = (part: string, reason: BedrockLeftOutReason, why?: string, at?: string) => void;

/** A noter that adds an element's lines to `out`. */
export function noter(element: Element, out: BedrockLeftOut[]): Note {
  return (part, reason, why, at) => {
    out.push({
      element: { id: element.id, kind: element.kind },
      part,
      reason,
      words: sentence(why ?? WHY[reason] ?? ''),
      ...(at === undefined ? {} : { at }),
    });
  };
}

/** The whole element left out: one sentence. */
export function wholly(
  element: Element,
  reason: BedrockLeftOutReason,
  words: string,
): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason, words }],
  };
}

/** An object, or an empty one. */
export const rec = (value: Json | undefined): JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};

/** A non-empty string, or `undefined`. */
export const str = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** A finite number, or `undefined`. */
export const num = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** A snake_case name in words. */
export const say = (name: string): string => name.replaceAll('_', ' ');
