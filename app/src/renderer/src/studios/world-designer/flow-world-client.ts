/**
 * The recogniser from a Web Worker (ADR 0139 D8; B925 part 2): one worker
 * (`flow-world.worker.ts`) answers which worlds of a project the old Make a world flows wrote.
 * Only the world's elements are sent (its kinds, the World Type list and the language files).
 * Without Web Workers (tests, a window without them) nothing is found unless a source is set
 * with {@link setFlowWorldSource}. The nearest preset's requests (B1038) go to the same worker
 * ({@link askNearest}; tests set {@link setNearestSource}).
 *
 * @packageDocumentation
 */

import type { TargetFacts } from '@msm/plugin-api';
import type { WorldRecognition } from '@msm/plugin-library/world-recognise';
import type {
  FlowWorldAnswer,
  FlowWorldRequest,
  NearestAnswer,
  NearestRequest,
} from './flow-world.worker';

/** Where answers come from: the worker by default. */
export type FlowWorldSource = (request: FlowWorldRequest) => Promise<WorldRecognition[]>;

/** The target's facts as plain data (a target carries functions a worker cannot take). */
export function plainFacts(target: TargetFacts): TargetFacts {
  return JSON.parse(JSON.stringify(target)) as TargetFacts;
}

interface WorkerLike {
  postMessage(message: (FlowWorldRequest | NearestRequest) & { id: number }): void;
  onmessage: ((event: { data: FlowWorldAnswer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

let worker: WorkerLike | null = null;
let nextId = 1;
const waiting = new Map<number, (answer: FlowWorldAnswer | null) => void>();
const facts = new WeakMap<TargetFacts, TargetFacts>();

function workerOf(): WorkerLike | null {
  if (worker !== null) return worker;
  if (typeof Worker === 'undefined') return null;
  const made = new Worker(new URL('./flow-world.worker.ts', import.meta.url), {
    type: 'module',
    name: 'msm-flow-world',
  }) as unknown as WorkerLike;
  made.onmessage = (event) => {
    const done = waiting.get(event.data.id);
    waiting.delete(event.data.id);
    done?.(event.data);
  };
  made.onerror = () => {
    for (const done of waiting.values()) done(null);
    waiting.clear();
    worker = null;
  };
  worker = made;
  return made;
}

const workerSource: FlowWorldSource = (request) => {
  const made = workerOf();
  if (made === null) return Promise.resolve([]);
  const id = nextId++;
  let plain = facts.get(request.target);
  if (plain === undefined) {
    plain = plainFacts(request.target);
    facts.set(request.target, plain);
  }
  return new Promise((resolve) => {
    waiting.set(id, (answer) =>
      resolve(answer !== null && 'worlds' in answer ? answer.worlds : []),
    );
    made.postMessage({ ...request, target: plain, id });
  });
};

let source: FlowWorldSource = workerSource;

/** Where the nearest preset's answers come from (ADR 0139 D22; B1038): the worker by default. */
export type NearestSource = (request: NearestRequest) => Promise<NearestAnswer>;

const nearestWorkerSource: NearestSource = (request) => {
  const made = workerOf();
  if (made === null) return Promise.reject(new Error('This window cannot run the search.'));
  const id = nextId++;
  let plain = facts.get(request.target);
  if (plain === undefined) {
    plain = plainFacts(request.target);
    facts.set(request.target, plain);
  }
  return new Promise((resolve, reject) => {
    waiting.set(id, (answer) => {
      if (answer !== null && 'nearest' in answer) resolve(answer.nearest);
      else
        reject(
          new Error(answer !== null && 'error' in answer ? answer.error : 'The search stopped.'),
        );
    });
    made.postMessage({ ...request, target: plain, id });
  });
};

let nearestSource: NearestSource = nearestWorkerSource;

/** One nearest request answered off the main thread (rejects on a failure). */
export function askNearest<R extends NearestRequest>(
  request: R,
): Promise<Extract<NearestAnswer, { op: R['op'] }>> {
  return nearestSource(request) as Promise<Extract<NearestAnswer, { op: R['op'] }>>;
}

/** Replaces where the nearest answers come from (tests); `null` puts the worker back. */
export function setNearestSource(next: NearestSource | null): void {
  nearestSource = next ?? nearestWorkerSource;
}

/** The worlds of `request` the old flows wrote (never throws: nothing on a failure). */
export function recogniseInWorker(request: FlowWorldRequest): Promise<WorldRecognition[]> {
  return source(request).catch(() => []);
}

/** Replaces where answers come from (tests); `null` puts the worker back. */
export function setFlowWorldSource(next: FlowWorldSource | null): void {
  source = next ?? workerSource;
}
