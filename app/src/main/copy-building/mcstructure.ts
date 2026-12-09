/**
 * Bedrock's `.mcstructure` in Copy a building's **From a file** (ADR 0146 D7 as amended by A8;
 * B1147): the file read by `@msm/interop`'s reader, its Bedrock states turned into the target's
 * Java states through the target's measured tables (its conversion facts, loaded on first use),
 * and every change named for the review step. Runs in the Copy a building jobs process only.
 *
 * @packageDocumentation
 */

import { inflateSync } from 'node:zlib';
import type { CopiedBlocks } from '@msm/buildings';
import {
  type BedrockDefaultStates,
  type JavaToMcstructureResult,
  javaToMcstructure,
  type McstructureChange,
  mcstructureToJava,
  readMcstructure,
  writeMcstructure,
} from '@msm/interop';
import type { BedrockBlockTables, Problem } from '@msm/plugin-api';
import { targetById } from '@msm/targets';

/** Whether a file is read as a Bedrock structure: by its ending. */
export function isMcstructureFile(name: string): boolean {
  return name.toLowerCase().endsWith('.mcstructure');
}

/** The target's measured tables and its palette version, or why there are none. */
async function bedrockFactsOf(
  targetId: string,
): Promise<{ tables: BedrockBlockTables; paletteVersion: number } | string> {
  const load = targetById(targetId)?.target.loadConversionFacts;
  if (load === undefined) return 'This version of Minecraft has no table of Bedrock blocks.';
  const facts = await load();
  return {
    tables: await facts.bedrock.loadBlockTables(),
    paletteVersion: facts.bedrock.paletteVersion,
  };
}

/** The most lines a problem names before "and N more". */
const LINES_MAX = 12;

const WHY: Record<McstructureChange['why'], string> = {
  'default-state': 'is a state this Minecraft does not know, so the block takes its usual state',
  'unknown-block': 'has no Java block',
  'comes-back-as': 'comes back as',
  'block-entity-contents': 'is left behind',
  'entity-left-out': 'is left behind',
};

/** The changes as plain sentences, one problem for the blocks and one for what is left. */
export function changeProblems(
  changes: readonly McstructureChange[],
  into: 'java' | 'bedrock',
): Problem[] {
  const blocks = changes.filter(
    (change) => change.why !== 'block-entity-contents' && change.why !== 'entity-left-out',
  );
  const left = changes.filter(
    (change) => change.why === 'block-entity-contents' || change.why === 'entity-left-out',
  );
  const problems: Problem[] = [];
  const listed = (lines: string[]): string =>
    lines.length > LINES_MAX
      ? `${lines.slice(0, LINES_MAX).join('; ')}; and ${lines.length - LINES_MAX} more`
      : lines.join('; ');
  if (blocks.length > 0) {
    const lines = blocks.map((change) => {
      const times = change.count === 1 ? '' : ` (${change.count} blocks)`;
      if (change.why === 'comes-back-as')
        return `${change.from} comes back as ${change.to}${times}`;
      if (change.why === 'unknown-block' && into === 'bedrock') {
        return `${change.from} has no Bedrock block and is left out${times}`;
      }
      if (change.why === 'unknown-block') {
        return `${change.from} has no Java block and is replaced on the next step${times}`;
      }
      return `${change.from} ${WHY[change.why]}: ${change.to}${times}`;
    });
    problems.push({
      severity: 'warning',
      code:
        into === 'java' ? 'buildings.bedrock-blocks-changed' : 'buildings.bedrock-export-changed',
      message:
        into === 'java'
          ? `Blocks that change on the way from Bedrock: ${listed(lines)}.`
          : `Blocks that change on the way to Bedrock: ${listed(lines)}.`,
    });
  }
  if (left.length > 0) {
    const lines = left.map((change) =>
      change.count === 1 ? change.from : `${change.from} (${change.count})`,
    );
    problems.push({
      severity: 'info',
      code: 'buildings.bedrock-left-behind',
      message: `Chests' and signs' contents and creatures do not cross between the editions; left behind: ${listed(lines)}.`,
    });
  }
  return problems;
}

/** A `.mcstructure` as a copy's blocks, or the problems that stop it. */
export async function readMcstructureCopy(
  bytes: Uint8Array,
  targetId: string,
  dataVersion: number,
  defaults: BedrockDefaultStates,
): Promise<{ blocks?: CopiedBlocks; problems: Problem[] }> {
  const read = readMcstructure(bytes, { inflate: (data) => inflateSync(data) });
  if (!read.ok) {
    return {
      problems: [
        {
          severity: 'error',
          code: 'buildings.bad-mcstructure',
          message: `This Bedrock structure file cannot be read: ${read.error.message}`,
        },
      ],
    };
  }
  const facts = await bedrockFactsOf(targetId);
  if (typeof facts === 'string') {
    return {
      problems: [{ severity: 'error', code: 'buildings.no-bedrock-table', message: facts }],
    };
  }
  const { blocks, changes } = mcstructureToJava(read.value, {
    tables: facts.tables,
    defaults,
    keepUnknownStates: true,
  });
  return {
    blocks: { ...blocks, dataVersion },
    problems: changeProblems(changes, 'java'),
  };
}

/**
 * A copy's blocks as a `.mcstructure` (version 1, uncompressed) and the changes named, for
 * **Export this building…** once the Building Studio offers it.
 */
export async function writeMcstructureOfCopy(
  blocks: CopiedBlocks,
  targetId: string,
  defaults: BedrockDefaultStates,
): Promise<{ bytes?: Uint8Array; problems: Problem[] }> {
  const facts = await bedrockFactsOf(targetId);
  if (typeof facts === 'string') {
    return {
      problems: [{ severity: 'error', code: 'buildings.no-bedrock-table', message: facts }],
    };
  }
  const written: JavaToMcstructureResult = javaToMcstructure(blocks, {
    tables: facts.tables,
    defaults,
    paletteVersion: facts.paletteVersion,
  });
  return {
    bytes: writeMcstructure(written.structure, { paletteVersion: facts.paletteVersion }),
    problems: changeProblems(written.changes, 'bedrock'),
  };
}
