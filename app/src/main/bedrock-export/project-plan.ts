/**
 * The whole project's Bedrock plan for the editor (ADR 0160 D3, D7 and D-e as found; B1432): the
 * window of a Bedrock or Both project gathers every element's lowering, as Export for Bedrock
 * does, and sends it over `bedrockExport:projectPlan`; main runs the export's own `plan` on the
 * whole project each time (B1426's BPQ2: 2 to 6 ms for 300 elements, so nothing is planned by
 * element) and says the answer by element: the counts the status bar shows, each element's lines
 * with `at` and `section` for the field notes and Things to fix, and the identifier lines. The
 * last plan is kept. The project's pictures and sounds are read through the asset reads' cache
 * (`plan.ts`), so an unchanged picture is not read again; structures are not written, since a
 * plan needs no bytes.
 *
 * In the lazy Bedrock export chunk with the assembler.
 *
 * @packageDocumentation
 */

import type { BedrockAddonInput, BedrockAddonPlan } from '@msm/exporters/bedrock-addon';
import type { BedrockLeftOut } from '@msm/plugin-api';
import type {
  BedrockExportFailure,
  BedrockExportRequest,
  BedrockProjectLine,
  BedrockProjectPlan,
  BedrockProjectPlanAnswer,
  BedrockProjectPlanElement,
} from '../../shared/bedrock-export';

/** The reasons whose lines are about Bedrock identifiers. */
const IDENTIFIER_REASONS: ReadonlySet<string> = new Set(['identifier-changed', 'identifier-clash']);

const keyOf = (element: { id: string; kind: string }): string => `${element.kind}|${element.id}`;

/** A line without its element. */
function lineOf(line: BedrockLeftOut): BedrockProjectLine {
  const { element: _element, ...rest } = line;
  return rest;
}

/**
 * The export's plan said by element: the counts as the card **What Bedrock gets** counts them
 * (`goes` and `goesWithChanges` by element, `left-out` and `carried` by status), each element's
 * lines, the identifier lines and the lines of no element.
 */
export function summarise(plan: BedrockAddonPlan, ms: number): BedrockProjectPlan {
  const elements = new Map<string, BedrockProjectPlanElement>();
  const counts = { goes: 0, changes: 0, leftOut: 0, carried: 0 };
  for (const element of plan.elements) {
    elements.set(keyOf(element), {
      id: element.id,
      kind: element.kind,
      bedrockId: element.bedrockId,
      status: element.status,
      lines: [],
    });
    if (element.status === 'goes') counts.goes += 1;
    else if (element.status === 'changes') counts.changes += 1;
    else if (element.status === 'left-out') counts.leftOut += 1;
    else counts.carried += 1;
  }
  const identifiers: BedrockLeftOut[] = [];
  const others: BedrockLeftOut[] = [];
  for (const line of plan.leftOut) {
    const element = elements.get(keyOf(line.element));
    if (element === undefined) others.push(line);
    else element.lines.push(lineOf(line));
    if (IDENTIFIER_REASONS.has(line.reason)) identifiers.push(line);
  }
  return {
    counts,
    elements: [...elements.values()],
    identifiers,
    others,
    bedrockVersion: plan.bedrockVersion,
    notes: [...plan.notes],
    ms,
  };
}

/** The structure writer of a plan: a plan writes no bytes, so it is never asked. */
export function noStructureBytes(): Uint8Array {
  return new Uint8Array(0);
}

/** What the planner needs from the service. */
export interface ProjectPlannerDeps {
  /**
   * The assembler's input for a request through the asset reads' cache, or why there is none
   * (the service's own preparation, so the editor's plan is the export's).
   */
  prepare(request: BedrockExportRequest): Promise<BedrockAddonInput | BedrockExportFailure>;
  /** The export's `plan`. */
  plan(input: BedrockAddonInput): BedrockAddonPlan;
  /** A clock in milliseconds; `performance.now` by default. */
  now?(): number;
}

/** The planner behind `bedrockExport:projectPlan`. */
export interface ProjectPlanner {
  plan(request: BedrockExportRequest): Promise<BedrockProjectPlanAnswer>;
  /** The last plan made, or `null` before the first. */
  last(): BedrockProjectPlan | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Makes the planner; see the module comment. */
export function createProjectPlanner(deps: ProjectPlannerDeps): ProjectPlanner {
  const now = deps.now ?? (() => performance.now());
  let last: BedrockProjectPlan | null = null;
  return {
    async plan(request) {
      const start = now();
      const prepared = await deps.prepare(request);
      if ('ok' in prepared) return prepared;
      try {
        const planned = deps.plan({
          ...prepared,
          output: 'folders',
          writeMcstructure: noStructureBytes,
        });
        last = summarise(planned, Math.round((now() - start) * 10) / 10);
        return { ok: true, plan: last };
      } catch (error) {
        return {
          ok: false,
          code: 'failed',
          message: `What goes to Bedrock could not be worked out: ${messageOf(error)}`,
        };
      }
    },
    last: () => last,
  };
}
