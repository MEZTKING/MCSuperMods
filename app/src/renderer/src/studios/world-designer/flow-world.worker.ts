/**
 * The recogniser's worker (ADR 0139 D8; B925 part 2): finds the worlds the old Make a world flows
 * wrote (`recogniseWorlds` of the library) off the main thread, so the recogniser is never in the
 * first paint. The fast path (a parse and one lowering per World Type) runs first; the lazy table
 * (`worldFlowTable`, every answer of the five flows lowered once, about a second) is built only
 * when a World Type the fast path did not find is in play, once per target, and kept. The lowering
 * is the `msm:world_design` kind's registered `lower()` (`lowerWorldDesign`; the kind registers
 * it as is, which `flow-world.test.tsx` checks). A Vite module worker in its own chunk, made by
 * `flow-world-client.ts`; tests call {@link recogniseFlowWorlds}.
 *
 * @packageDocumentation
 */

import type { Element, TargetFacts } from '@msm/plugin-api';
import {
  recogniseWorlds,
  type WorldElement,
  type WorldFlowTable,
  type WorldRecognition,
  worldFlowTable,
} from '@msm/plugin-library/world-recognise';
import { lowerWorldDesign } from '@msm/plugin-worldgen';

/** A request: the project's world elements, the target's facts as plain data, the open element. */
export interface FlowWorldRequest {
  readonly elements: readonly WorldElement[];
  readonly target: TargetFacts;
  /** The open element: the table is built only for a World Type it belongs to. */
  readonly open?: { readonly id: string; readonly kind: string } | undefined;
}

/** The answer of a request. */
export type FlowWorldAnswer =
  | { readonly id: number; readonly worlds: WorldRecognition[] }
  | { readonly id: number; readonly error: string };

const WORLD_PRESET_KIND = 'minecraft:worldgen/world_preset';

/** The lowering: the design kind's registered `lower()`. */
export const designLowering = (design: Element, target: TargetFacts) =>
  lowerWorldDesign(design, target);

const tables = new Map<string, Promise<WorldFlowTable>>();

/** The lazy table of a target, built once. */
function tableOf(target: TargetFacts): Promise<WorldFlowTable> {
  let table = tables.get(target.id);
  if (table === undefined) {
    table = worldFlowTable(target, designLowering);
    tables.set(target.id, table);
    table.catch(() => tables.delete(target.id));
  }
  return table;
}

/** Whether `open` belongs to the World Type `presetId` (its own folder, or a dimension type). */
function touches(open: { id: string; kind: string }, presetId: string): boolean {
  return (
    open.id === presetId ||
    open.id.startsWith(`${presetId}/`) ||
    open.kind === 'minecraft:dimension_type'
  );
}

/** The worlds of the request's elements that one of the old flows wrote, byte for byte. */
export async function recogniseFlowWorlds(request: FlowWorldRequest): Promise<WorldRecognition[]> {
  const { elements, target, open } = request;
  if (target.worldgen.designer === undefined) return [];
  const found = await recogniseWorlds(elements, target, designLowering, { table: false });
  const known = new Set(found.map((entry) => entry.presetId));
  const missing = elements.some(
    (entry) =>
      entry.kind === WORLD_PRESET_KIND &&
      !known.has(entry.id) &&
      (open === undefined || touches(open, entry.id)),
  );
  if (!missing) return found;
  return recogniseWorlds(elements, target, designLowering, { prebuilt: await tableOf(target) });
}

interface WorkerScope {
  postMessage(message: FlowWorldAnswer): void;
  onmessage: ((event: { data: FlowWorldRequest & { id: number } }) => void) | null;
}

// Wired only inside a worker.
if (typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined') {
  const scope = globalThis as unknown as WorkerScope;
  scope.onmessage = (event) => {
    const { id, ...request } = event.data;
    recogniseFlowWorlds(request).then(
      (worlds) => scope.postMessage({ id, worlds }),
      (error: unknown) =>
        scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) }),
    );
  };
}
