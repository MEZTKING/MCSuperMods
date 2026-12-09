/**
 * **Export this building…**'s Bedrock structure (ADR 0145 D12 with ADR 0146 A8; B1131 over
 * B1147's writer): a building of the open project sent to main by its pieces, joined there and
 * written as one `.mcstructure` into a file main asks for. A lazy chunk of its own, loaded when
 * the button is pressed.
 *
 * @packageDocumentation
 */

import type { Json, Problem } from '@msm/plugin-api';
import type {
  CopyBuildingPieceInput,
  CopyBuildingPlatform,
  CopyBuildingVec3,
} from '../../../shared/copy-building';

const vec3 = (value: unknown, fallback: CopyBuildingVec3): CopyBuildingVec3 =>
  Array.isArray(value) && value.length === 3 && value.every((v) => Number.isInteger(v))
    ? (value as CopyBuildingVec3)
    : fallback;

let sessions = 0;

/** What the window says afterwards, and the changes for Problems. */
export interface McstructureExportOutcome {
  kind: 'info' | 'error';
  text: string;
  problems: Problem[];
}

/**
 * Writes building `id` of `elements` as one Bedrock structure: every piece's contents go with
 * the one call (a fresh session holds none), and the session is forgotten afterwards.
 */
export async function exportBuildingAsMcstructure(
  platform: CopyBuildingPlatform,
  targetId: string,
  elements: readonly { id: string; kind: string; data?: Json }[],
  id: string,
): Promise<McstructureExportOutcome | null> {
  const write = platform.exportMcstructure;
  if (write === undefined) {
    return { kind: 'error', text: 'This window cannot write a Bedrock structure.', problems: [] };
  }
  const element = elements.find((entry) => entry.id === id && entry.kind === 'msm:building');
  const data = (
    typeof element?.data === 'object' && element.data !== null ? element.data : {}
  ) as Record<string, unknown>;
  const byId = new Map(elements.map((entry) => [entry.id, entry]));
  const encoder = new TextEncoder();
  const pieces: CopyBuildingPieceInput[] = [];
  for (const piece of (Array.isArray(data.pieces) ? data.pieces : []) as {
    structure?: unknown;
    offset?: unknown;
  }[]) {
    if (typeof piece?.structure !== 'string') continue;
    const template = byId.get(piece.structure)?.data;
    if (template === undefined) {
      return {
        kind: 'error',
        text: `${id} cannot be exported: its piece ${piece.structure} is not in the mod.`,
        problems: [],
      };
    }
    pieces.push({
      key: `${pieces.length}:${piece.structure}`,
      offset: vec3(piece.offset, [0, 0, 0]),
      data: encoder.encode(JSON.stringify(template)),
    });
  }
  if (pieces.length === 0) {
    return { kind: 'error', text: `${id} has no pieces to export.`, problems: [] };
  }
  sessions += 1;
  const session = `export-mcstructure-${sessions}`;
  try {
    const answer = await write({
      session,
      targetId,
      what: { type: 'pieces', size: vec3(data.size, [1, 1, 1]), pieces },
      name: id.slice(id.lastIndexOf(':') + 1).replaceAll('/', '_'),
    });
    if (answer.ok) {
      const changes = answer.problems.length;
      return {
        kind: 'info',
        text: `Exported ${id} as a Bedrock structure to ${answer.path}.${changes > 0 ? ' Some blocks change on the way to Bedrock: see Problems.' : ''}`,
        problems: answer.problems,
      };
    }
    if (answer.cancelled === true) return null;
    return {
      kind: 'error',
      text:
        answer.problems.find((problem) => problem.severity === 'error')?.message ??
        'The Bedrock structure could not be written.',
      problems: answer.problems,
    };
  } finally {
    void platform.cancel({ session, forget: true }).catch(() => undefined);
  }
}
