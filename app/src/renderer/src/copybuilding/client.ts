/**
 * Copy a building's side of main's `copyBuilding:*` channels for one dialog or Studio (ADR 0145
 * D10; B1125): the session id, the walks through `mesh` and `makePieces` until `next` is `null`,
 * the piece contents sent once when main says it lacks them, and a cancel told apart from a
 * failure. Pure over the platform it is given, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import type {
  CopyBuildingContext,
  CopyBuildingCopyInfo,
  CopyBuildingMakePiecesRequest,
  CopyBuildingMeshPiece,
  CopyBuildingMeshRequest,
  CopyBuildingPieceInput,
  CopyBuildingPlatform,
  CopyBuildingVec3,
} from '../../../shared/copy-building';

/** The start of the message of a call main rejected because the session's job was cancelled. */
export const CANCELLED = 'copyBuilding.cancelled';

/** Whether `error` is a cancel (B1123: the rejection's message starts {@link CANCELLED}). */
export function isCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  // Electron prefixes a rejected `invoke` with where it came from.
  return message.startsWith(CANCELLED) || message.includes(`: ${CANCELLED}`);
}

let counter = 0;

/** A new session id (`[A-Za-z0-9_.:-]{1,64}`, B1123). */
export function newSessionId(prefix = 'copy'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/** One part of a walk through `mesh`. */
export interface MeshPart {
  pieces: CopyBuildingMeshPiece[];
  size: CopyBuildingVec3;
  total: { pieces: number; quads: number; blocks: number };
  coloured: boolean;
  copy?: CopyBuildingCopyInfo;
}

/** A refusal of a walk: main's problems, in plain sentences. */
export class CopyRefused extends Error {
  readonly sentences: string[];
  constructor(sentences: string[]) {
    super(sentences.join(' '));
    this.sentences = sentences;
  }
}

const sentences = (problems: readonly { message: string }[]): string[] =>
  problems.length === 0 ? ['This could not be done.'] : problems.map((problem) => problem.message);

/**
 * A source answer's success, or a throw the steps' `run` shows: a {@link CopyRefused} with main's
 * sentences, or a cancel when the user closed main's open dialog.
 */
export function answered<A extends { ok: boolean }>(
  answer: A | { ok: false; cancelled?: true; problems: readonly { message: string }[] },
): Extract<A, { ok: true }> {
  if (answer.ok) return answer as Extract<A, { ok: true }>;
  const refusal = answer as { cancelled?: true; problems: readonly { message: string }[] };
  throw refusal.cancelled === true
    ? new Error(CANCELLED)
    : new CopyRefused(sentences(refusal.problems));
}

/** What a step says for a thrown `error`; nothing for a cancel. */
export function sentencesOf(error: unknown): string[] {
  if (isCancel(error)) return [];
  if (error instanceof CopyRefused) return error.sentences;
  return [error instanceof Error ? error.message : String(error)];
}

/** The elements `makePieces` answers, parsed. */
export interface MadeElements {
  building: { id: string; kind: string; data: unknown } | null;
  pieces: { id: string; kind: string; data: unknown }[];
  problems: { severity: string; message: string }[];
}

/** A dialog's or Studio's session with main; see the module comment. */
export class CopyClient {
  readonly platform: CopyBuildingPlatform;
  readonly targetId: string;
  readonly session: string;
  #context: CopyBuildingContext | undefined;
  #contextSent = false;

  constructor(
    platform: CopyBuildingPlatform,
    targetId: string,
    context?: CopyBuildingContext,
    session: string = newSessionId(),
  ) {
    this.platform = platform;
    this.targetId = targetId;
    this.session = session;
    this.#context = context;
  }

  /** The context to send with the next call: once, and again after {@link setContext}. */
  context(): { context?: CopyBuildingContext } {
    if (this.#contextSent || this.#context === undefined) return {};
    this.#contextSent = true;
    return { context: this.#context };
  }

  setContext(context: CopyBuildingContext | undefined): void {
    this.#context = context;
    this.#contextSent = false;
  }

  /**
   * Walks `mesh` from the start until `next` is `null`, handing each part to `onPart`. Pieces
   * main lacks are sent with `data` from `pieceData` once, then by key alone. Stops early,
   * without an error, when `current()` turns false (a newer walk started).
   *
   * @throws CopyRefused When main refuses; a cancel rejects as main rejected it.
   */
  async meshAll(
    what: CopyBuildingMeshRequest['what'],
    onPart: (part: MeshPart) => void,
    options: {
      only?: number[];
      current?: () => boolean;
      pieceData?: (key: string) => Uint8Array | undefined;
    } = {},
  ): Promise<void> {
    let from: number | undefined;
    let request = what;
    let resent = false;
    for (;;) {
      const answer = await this.platform.mesh({
        session: this.session,
        targetId: this.targetId,
        ...this.context(),
        what: request,
        ...(options.only === undefined ? {} : { only: options.only }),
        ...(from === undefined ? {} : { from }),
      });
      if (options.current !== undefined && !options.current()) return;
      if (!answer.ok) {
        const missing = answer.missing ?? [];
        if (missing.length > 0 && !resent && request.type === 'pieces' && options.pieceData) {
          resent = true;
          request = withData(request, missing, options.pieceData);
          continue;
        }
        throw new CopyRefused(sentences(answer.problems));
      }
      if (request.type === 'pieces' && resent) request = withoutData(request);
      onPart({
        pieces: answer.pieces,
        size: answer.size,
        total: answer.total,
        coloured: answer.coloured,
        ...(answer.copy === undefined ? {} : { copy: answer.copy }),
      });
      if (answer.next === null) return;
      from = answer.next;
    }
  }

  /** Walks `makePieces` until `next` is `null` and parses the elements. */
  async makeAll(
    request: Omit<CopyBuildingMakePiecesRequest, 'session' | 'targetId' | 'from'>,
    onProgress?: (done: number, total: number) => void,
  ): Promise<MadeElements> {
    const decoder = new TextDecoder();
    const out: MadeElements = { building: null, pieces: [], problems: [] };
    let from: number | undefined;
    for (;;) {
      const answer = await this.platform.makePieces({
        ...request,
        session: this.session,
        targetId: this.targetId,
        ...(from === undefined ? {} : { from }),
      });
      if (!answer.ok) throw new CopyRefused(sentences(answer.problems));
      if (answer.building !== null) out.building = JSON.parse(decoder.decode(answer.building));
      for (const piece of answer.pieces) out.pieces.push(JSON.parse(decoder.decode(piece)));
      out.problems.push(...answer.problems);
      onProgress?.(out.pieces.length, answer.total);
      if (answer.next === null) return out;
      from = answer.next;
    }
  }

  /** Stops the running job; `forget` also drops the session's copies (the dialog closed). */
  cancel(forget = false): Promise<void> {
    return this.platform.cancel({ session: this.session, ...(forget ? { forget: true } : {}) });
  }
}

/** `request` with the contents of the `missing` pieces. */
function withData(
  request: { type: 'pieces'; size: CopyBuildingVec3; pieces: CopyBuildingPieceInput[] },
  missing: readonly string[],
  data: (key: string) => Uint8Array | undefined,
) {
  const wanted = new Set(missing);
  return {
    ...request,
    pieces: request.pieces.map((piece) => {
      const bytes = wanted.has(piece.key) ? data(piece.key) : undefined;
      return bytes === undefined ? piece : { ...piece, data: bytes };
    }),
  };
}

/** `request` with keys alone (main keeps what it was sent). */
function withoutData(request: {
  type: 'pieces';
  size: CopyBuildingVec3;
  pieces: CopyBuildingPieceInput[];
}) {
  return {
    ...request,
    pieces: request.pieces.map(({ key, offset }) => ({ key, offset })),
  };
}
