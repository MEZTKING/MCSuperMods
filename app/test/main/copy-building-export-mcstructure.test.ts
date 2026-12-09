/**
 * **Export this building…**'s Bedrock structure (ADR 0145 D12; B1131 over B1147's writer): the
 * jobs process joins a project building's pieces and writes one `.mcstructure` that reads back
 * with every block in its place; pieces it lacks are asked for by key; a box past the format's
 * limit is refused in words.
 */
import { readMcstructure } from '@msm/interop';
import { defaultTargetId } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { createJobRunner } from '../../src/main/copy-building/jobs';
import type { JobEnvelope, JobHost } from '../../src/main/copy-building/protocol';

const targetId = defaultTargetId;
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

/** Two pieces of a 4 by 2 by 2 building: stone on the left half, oak planks on the right. */
const LEFT = {
  size: [2, 2, 2],
  palette: ['minecraft:stone'],
  blocks: [
    [0, 0, 0, 0],
    [1, 1, 1, 0],
  ],
};
const RIGHT = {
  size: [2, 2, 2],
  palette: ['minecraft:oak_planks'],
  blocks: [[0, 0, 1, 0]],
};

function envelope(job: number, request: JobEnvelope['request']): JobEnvelope {
  return { kind: 'job', job, targetId, colours: null, request };
}

describe('the Bedrock structure of a project building', () => {
  it('joins the pieces and writes every block in its place', async () => {
    const runner = createJobRunner();
    const missing = await runner.run(
      envelope(1, {
        type: 'exportMcstructure',
        what: {
          type: 'pieces',
          size: [4, 2, 2],
          pieces: [
            { key: 'left', offset: [0, 0, 0] },
            { key: 'right', offset: [2, 0, 0] },
          ],
        },
      }),
      {} as JobHost,
    );
    expect(missing.result).toEqual({ ok: false, missing: ['left', 'right'], problems: [] });

    const outcome = await runner.run(
      envelope(2, {
        type: 'exportMcstructure',
        what: {
          type: 'pieces',
          size: [4, 2, 2],
          pieces: [
            { key: 'left', offset: [0, 0, 0], data: encode(LEFT) },
            { key: 'right', offset: [2, 0, 0], data: encode(RIGHT) },
          ],
        },
      }),
      {} as JobHost,
    );
    const result = outcome.result as { ok: true; bytes: Uint8Array };
    expect(result.ok).toBe(true);
    const read = readMcstructure(result.bytes);
    if (!read.ok) throw read.error;
    expect(read.value.size).toEqual([4, 2, 2]);
    const at = (x: number, y: number, z: number) => {
      // Bedrock's layers run z fastest, then y, then x.
      const index = read.value.layers[0][x * 2 * 2 + y * 2 + z] as number;
      return read.value.palette[index]?.name;
    };
    expect(at(0, 0, 0)).toBe('minecraft:stone');
    expect(at(1, 1, 1)).toBe('minecraft:stone');
    expect(at(2, 0, 1)).toBe('minecraft:oak_planks');
    expect(at(3, 1, 0)).toBe('minecraft:air');
  });

  it('refuses a box past what a Bedrock structure holds', async () => {
    const outcome = await createJobRunner().run(
      envelope(1, {
        type: 'exportMcstructure',
        what: {
          type: 'pieces',
          size: [512, 384, 512],
          pieces: [{ key: 'left', offset: [0, 0, 0], data: encode(LEFT) }],
        },
      }),
      {} as JobHost,
    );
    expect(outcome.result).toMatchObject({
      ok: false,
      problems: [{ severity: 'error', code: 'buildings.mcstructure-too-large' }],
    });
  });
});
