/**
 * The limits of working together (ADR 0162 D4 and D-i as found, B1471 TQ1 and TQ6): what one
 * message, one file, one join and one guest's unsent changes may hold, and how long the host
 * keeps what it needs for the clash rule. Both sides enforce them on what they receive.
 *
 * @packageDocumentation
 */

const KIB = 1024;
const MIB = 1024 * KIB;

/** The version of the protocol this code speaks (ADR 0162 D4). */
export const TOGETHER_PROTOCOL_VERSION = 1;

const LIMITS = {
  /** One frame on the data channel, under Chromium's `maxMessageSize` of 256 KiB. */
  frameBytes: 64 * KIB,
  /** The bytes of a file one binary chunk carries, leaving room in a frame for its headers. */
  chunkBytes: 60 * KIB,
  /** One message (a change, the hello, the mod's list) after framing. */
  messageBytes: 2 * MIB,
  /** One file of the mod (an asset, an element file, `msm.project.json`). */
  fileBytes: 16 * MIB,
  /** Every byte of the mod a join sends. */
  joinBytes: 256 * MIB,
  /** The files in the mod's list. */
  joinFiles: 100_000,
  /** The send queue is paused above this many bytes waiting... */
  sendQueueHighBytes: 8 * MIB,
  /** ...and resumed below this many. */
  sendQueueLowBytes: 1 * MIB,
  /** A guest's unsent and unanswered changes, by count... */
  pendingChanges: 500,
  /** ...and by their size as sent. */
  pendingBytes: 4 * MIB,
  /** One presence message. */
  presenceBytes: 1 * KIB,
  /** Presence messages a person may send in one second. */
  presencePerSecond: 10,
  /** The host's clash log, by count... */
  clashLogEntries: 2_000,
  /** ...and by age. */
  clashLogMs: 5 * 60 * 1000,
  /** An invite or answer code. */
  codeCharacters: 2_000,
  /** How long a text stays held after its holder last typed in it (ADR 0162 D5). */
  holdAfterMs: 10_000,
  /** Addressed operations in one change. */
  changeOperations: 20_000,
  /** Asset writes in one change. */
  changeAssets: 2_000,
  /** Files asked for in one byte request. */
  requestFiles: 10_000,
  /** How deep a value inside a change may nest. */
  valueDepth: 64,
  /** Segments in one path inside an element or the project. */
  pathSegments: 64,
  /** One path segment, a project-relative path, a label or an id, in characters. */
  textCharacters: 512,
  /** A person's shown name, in characters. */
  nameCharacters: 40,
};

/** The limits' type: a number for each. */
export type TogetherLimits = { readonly [K in keyof typeof LIMITS]: number };

/** The limits, in bytes, counts and milliseconds. */
export const TOGETHER_LIMITS: TogetherLimits = /* @__PURE__ */ Object.freeze(LIMITS);

/**
 * At most `perSecond` events in any second, from the given clock: presence's 10 a second
 * (D-i). Returns whether the next event is allowed and, when it is, counts it.
 *
 * @param perSecond - Events allowed in one second.
 * @param now - The clock, in milliseconds.
 */
export function rateGate(perSecond: number, now: () => number = Date.now): () => boolean {
  const times: number[] = [];
  return () => {
    const time = now();
    while (times.length > 0 && time - (times[0] as number) >= 1000) times.shift();
    if (times.length >= perSecond) return false;
    times.push(time);
    return true;
  };
}
