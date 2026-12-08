/**
 * The structures worker (ADR 0122 D2, D5; B640): a Vite module worker in its own chunk, loaded by
 * `client.ts` with `?worker`. With `terrain/worker.ts` it is the only module of the app that
 * imports `@msm/terrain` (`test/components/terrain/imports.test.ts` lists both), so the jigsaw
 * assembler never runs on the renderer's main thread.
 *
 * - **Steps in batches.** The assembler is a generator; the worker answers its steps every
 *   {@link BATCH_MS} or {@link BATCH_STEPS}, whichever comes first, and yields between batches so
 *   a `cancel` or a newer request is seen. A placed piece carries its blocks where they stand
 *   (every member of a list element, B712) and the two jigsaw blocks that met.
 * - **For a ground** (B642): a job with `ground` (Try it's **Walk in it** and the pieces on My
 *   world generation) has each member's template, or the piece's one template, run through its own
 *   processor list before its blocks are worked out, so the ground shows the processed building.
 *   The assembly view's jobs carry no `ground` and are unchanged.
 * - **Templates kept by key.** A template arrives with a key that changes when it does; the
 *   worker hands the assembler the same object for the same key, so the engine's per-template
 *   work (its jigsaws and boxes for the four turns) is done once.
 */

import * as terrain from '@msm/terrain';
import { createProcessorHost, isProcessorRequest } from '../processors/host';
import type { PieceTemplate as ReaderPieceTemplate } from '../vanilla-pieces';
import { jigsawState, type PiecePart, partsCells } from './cells';
import type {
  AssembledPiece,
  AssemblyAnswer,
  AssemblyJob,
  AssemblyRequest,
  AssemblyStep,
  JigsawStructureData,
  MetJigsaws,
  PieceMember,
  PoolData,
  ViewStep,
} from './client';

/** Whether two types are the same (each assignable to the other). */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** `client.ts` and `vanilla-pieces.ts` mirror the engine's types; this fails when they drift. */
export const TYPES_MATCH_ENGINE: [
  Same<AssemblyStep, terrain.AssemblyStep>,
  Same<AssembledPiece, terrain.AssembledPiece>,
  Same<PieceMember, terrain.PieceMember>,
  Same<PoolData, terrain.PoolData>,
  Same<JigsawStructureData, terrain.JigsawStructureData>,
  Same<ReaderPieceTemplate, terrain.PieceTemplate>,
] = [true, true, true, true, true, true];

/** The engine functions the worker calls (tests pass the real engine). */
export type AssemblyEngine = Pick<
  typeof terrain,
  'assembleSteps' | 'pieceJigsaws' | 'pieceOrigin' | 'rotateVec'
> &
  Partial<Pick<typeof terrain, 'processTemplate'>>;

/**
 * What a ground's assembly adds to a job (B642): the processor lists its pieces name, by
 * namespaced id, as the data holds them (`{ processors: [...] }`). A list not given leaves its
 * pieces unprocessed (the caller says so).
 */
export interface GroundExtras {
  readonly processorLists: Readonly<Record<string, unknown>>;
}

/** A job for a ground: the assembly view's job with {@link GroundExtras}. */
export type GroundAssemblyJob = AssemblyJob & { readonly ground?: GroundExtras };

/** The world a ground's processors see: nothing known (on land they are about right). */
const NO_WORLD: terrain.ProcessorWorld = { blockAt: () => null, surfaceAt: () => null };

/** Answers are sent at least this often while an assembly runs. */
export const BATCH_MS = 16;
/** Or after this many steps. */
export const BATCH_STEPS = 64;

/** The number a seed text assembles with: the live views' `seedNumber` rule, as a 64-bit value. */
export function seedBigint(text: string): bigint {
  const trimmed = text.trim();
  if (/^-?\d+$/.test(trimmed)) {
    try {
      return BigInt.asIntN(64, BigInt(trimmed));
    } catch {
      // Falls through to the hash.
    }
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash = Math.imul(hash ^ trimmed.charCodeAt(i), 0x01000193);
  }
  return BigInt(hash >>> 0);
}

const TURNS: Readonly<Record<terrain.PieceRotation, number>> = {
  none: 0,
  clockwise_90: 1,
  clockwise_180: 2,
  counterclockwise_90: 3,
};

/** What the worker's message handler calls. */
export interface AssemblyHost {
  receive(message: AssemblyRequest): void;
}

/**
 * The worker's logic, apart from the worker scope so tests can drive it.
 *
 * @param engine - `@msm/terrain` (tests pass it too: the real assembler).
 * @param post - Sends to the main thread.
 * @param schedule - Runs the next batch later (default `setTimeout(run, 0)`).
 * @param now - The clock (default `performance.now`).
 */
export function createAssemblyHost(
  engine: AssemblyEngine,
  post: (answer: AssemblyAnswer) => void,
  schedule: (run: () => void) => void = (run) => {
    setTimeout(run, 0);
  },
  now: () => number = () => performance.now(),
): AssemblyHost {
  /** Templates by key, so the same template is the same object across requests. */
  let kept = new Map<string, terrain.PieceTemplate>();
  let current = 0;

  const start = (token: number, job: GroundAssemblyJob) => {
    current = token;
    const began = now();
    const seed = seedBigint(job.seed);
    const ground = job.ground;
    /** A template run through its processor list for a ground, else itself. */
    const processed = (
      template: terrain.PieceTemplate,
      listId: string | null,
      rotation: terrain.PieceRotation,
      origin: readonly [number, number, number],
    ): terrain.PieceTemplate => {
      if (ground === undefined || listId === null || engine.processTemplate === undefined) {
        return template;
      }
      const list = ground.processorLists[listId];
      if (list === undefined || template.blocks === null) return template;
      const result = engine.processTemplate({
        template,
        list,
        rotation,
        origin: [origin[0], origin[1], origin[2]],
        seed,
        world: NO_WORLD,
      });
      return { ...template, blocks: result.after, palette: result.palette };
    };
    const nextKept = new Map<string, terrain.PieceTemplate>();
    const templates = new Map<string, terrain.PieceTemplate>();
    for (const [id, { key, template }] of Object.entries(job.templates)) {
      const known = kept.get(key) ?? (template as terrain.PieceTemplate);
      nextKept.set(key, known);
      templates.set(id, known);
    }
    kept = nextKept;
    const steps = engine.assembleSteps({
      structure: job.structure,
      pools: (id) => job.pools[id] ?? null,
      templates: (id) => templates.get(id) ?? null,
      seed,
      origin: job.origin,
      pieceLimit: job.pieceLimit,
    });
    /** Each placed piece, its first template, and where that template stands (its jigsaws). */
    const placed: {
      piece: terrain.AssembledPiece;
      template: terrain.PieceTemplate | null;
      lead: Pick<terrain.AssembledPiece, 'box' | 'rotation'>;
    }[] = [];
    let stoppedAtLimit = false;

    const viewStep = (step: terrain.AssemblyStep): ViewStep => {
      if (step.kind !== 'placed') return step;
      const { piece } = step;
      const template = piece.template === null ? null : (templates.get(piece.template) ?? null);
      const turns = TURNS[piece.rotation] ?? 0;
      // A list element's piece: every member at its own box (B712); else the one template.
      const parts: PiecePart[] = [];
      if (piece.members !== undefined) {
        for (const member of piece.members) {
          const t = templates.get(member.template);
          if (t === undefined) continue;
          const at = { box: member.box, rotation: piece.rotation };
          const origin = engine.pieceOrigin(at, t.size);
          parts.push({
            template: processed(t, member.processors, piece.rotation, origin),
            origin,
          });
        }
      } else if (template !== null) {
        const origin = engine.pieceOrigin(piece, template.size);
        parts.push({
          template: processed(template, piece.processors, piece.rotation, origin),
          origin,
        });
      }
      const lead = { box: piece.members?.[0]?.box ?? piece.box, rotation: piece.rotation };
      placed[piece.index] = { piece, template, lead };
      const cells =
        parts.length === 0
          ? { palette: [], blocks: [] }
          : partsCells(parts, turns, engine.rotateVec);
      let met: MetJigsaws | null = null;
      const parent = piece.parent === null ? undefined : placed[piece.parent];
      if (piece.joinedBy !== null && parent?.template && template !== null) {
        const a = engine.pieceJigsaws(parent.lead, parent.template)[piece.joinedBy.parentJigsaw];
        const b = engine.pieceJigsaws(lead, template)[piece.joinedBy.jigsaw];
        if (a !== undefined && b !== undefined) {
          met = {
            parent: a.pos,
            child: b.pos,
            parentState: jigsawState(a.block.orientation, TURNS[parent.piece.rotation] ?? 0),
            childState: jigsawState(b.block.orientation, turns),
          };
        }
      }
      return { kind: 'placed', piece, cells, met };
    };

    const run = (): void => {
      if (current !== token) return;
      const batch: ViewStep[] = [];
      const batchStart = now();
      try {
        for (;;) {
          const next = steps.next();
          if (next.done === true) {
            if (batch.length > 0) post({ token, kind: 'steps', steps: batch });
            post({ token, kind: 'done', ms: now() - began, stoppedAtLimit });
            if (current === token) current = 0;
            return;
          }
          const step = next.value;
          if (step.kind === 'stopped') stoppedAtLimit = step.reason === 'piece_limit';
          batch.push(viewStep(step));
          if (batch.length >= BATCH_STEPS || now() - batchStart >= BATCH_MS) break;
        }
      } catch (error) {
        post({
          token,
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
        if (current === token) current = 0;
        return;
      }
      post({ token, kind: 'steps', steps: batch });
      schedule(run);
    };
    run();
  };

  return {
    receive(message) {
      if (message.kind === 'cancel') {
        if (current === message.token) current = 0;
        return;
      }
      start(message.token, message.job);
    },
  };
}

interface WorkerScope {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent<AssemblyRequest>) => void) | null;
}

// Wired only inside a worker; tests import the module and call `createAssemblyHost`.
if (typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined') {
  const scope = globalThis as unknown as WorkerScope;
  // B1077: the engine's functions by name, never the namespace object, so the bundler keeps only
  // the assembler and the processors (handing `terrain` itself kept every export of the package,
  // a second copy of the terrain worker's generation code in this chunk).
  const engine = {
    assembleSteps: terrain.assembleSteps,
    pieceJigsaws: terrain.pieceJigsaws,
    pieceOrigin: terrain.pieceOrigin,
    rotateVec: terrain.rotateVec,
    processTemplate: terrain.processTemplate,
  } satisfies AssemblyEngine;
  const host = createAssemblyHost(engine, (answer) => scope.postMessage(answer));
  // B641: the processor view's messages go to the processors host.
  const processors = createProcessorHost(engine, (answer) => scope.postMessage(answer));
  scope.onmessage = (event) => {
    const message: unknown = event.data;
    if (isProcessorRequest(message)) processors.receive(message);
    else host.receive(event.data);
  };
}
