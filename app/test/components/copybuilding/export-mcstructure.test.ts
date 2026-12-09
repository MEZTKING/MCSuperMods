/**
 * **Export this building…**'s Bedrock structure in the window (ADR 0145 D12; B1131): the helper
 * sends every piece of a project building with the one call, forgets its session afterwards,
 * says nothing when the save dialog is closed and names a piece the mod lacks.
 */
import type { Json } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { exportBuildingAsMcstructure } from '../../../src/renderer/src/copybuilding/export-mcstructure';
import type {
  CopyBuildingExportMcstructureRequest,
  CopyBuildingPlatform,
} from '../../../src/shared/copy-building';

const targetId = 'mc-26.3';
const LEFT = {
  size: [2, 2, 2],
  palette: ['minecraft:stone'],
  blocks: [
    [0, 0, 0, 0],
    [1, 1, 1, 0],
  ],
};
const RIGHT = { size: [2, 2, 2], palette: ['minecraft:oak_planks'], blocks: [[0, 0, 1, 0]] };

describe('the window’s Bedrock export', () => {
  const elements: { id: string; kind: string; data?: Json }[] = [
    {
      id: 'ruby:tower',
      kind: 'msm:building',
      data: {
        size: [4, 2, 2],
        origin: [2, 0, 1],
        pieces: [
          { structure: 'ruby:tower/piece_0_0_0', offset: [0, 0, 0] },
          { structure: 'ruby:tower/piece_1_0_0', offset: [2, 0, 0] },
        ],
      },
    },
    { id: 'ruby:tower/piece_0_0_0', kind: 'minecraft:structure_template', data: LEFT as Json },
    { id: 'ruby:tower/piece_1_0_0', kind: 'minecraft:structure_template', data: RIGHT as Json },
  ];

  it('sends every piece once and forgets the session', async () => {
    const calls: CopyBuildingExportMcstructureRequest[] = [];
    const cancel = vi.fn(async () => undefined);
    const platform = {
      exportMcstructure: async (request: CopyBuildingExportMcstructureRequest) => {
        calls.push(request);
        return { ok: true as const, path: '/out/tower.mcstructure', problems: [] };
      },
      cancel,
    } as unknown as CopyBuildingPlatform;
    const outcome = await exportBuildingAsMcstructure(platform, targetId, elements, 'ruby:tower');
    expect(outcome).toEqual({
      kind: 'info',
      text: 'Exported ruby:tower as a Bedrock structure to /out/tower.mcstructure.',
      problems: [],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.name).toBe('tower');
    expect(calls[0]?.what.size).toEqual([4, 2, 2]);
    expect(calls[0]?.what.pieces.map((piece) => piece.offset)).toEqual([
      [0, 0, 0],
      [2, 0, 0],
    ]);
    expect(calls[0]?.what.pieces.every((piece) => piece.data !== undefined)).toBe(true);
    expect(cancel).toHaveBeenCalledWith({ session: calls[0]?.session, forget: true });
  });

  it('says nothing when the save dialog is closed, and names a missing piece', async () => {
    const platform = {
      exportMcstructure: async () => ({
        ok: false as const,
        cancelled: true as const,
        problems: [],
      }),
      cancel: async () => undefined,
    } as unknown as CopyBuildingPlatform;
    expect(await exportBuildingAsMcstructure(platform, targetId, elements, 'ruby:tower')).toBe(
      null,
    );
    const outcome = await exportBuildingAsMcstructure(
      platform,
      targetId,
      elements.slice(0, 2),
      'ruby:tower',
    );
    expect(outcome?.kind).toBe('error');
    expect(outcome?.text).toContain('ruby:tower/piece_1_0_0 is not in the mod');
  });
});
