// @vitest-environment happy-dom
/**
 * Copy a building's dialog over a stand-in main (B1125; ADR 0145 D1, D3, D7): the four source
 * cards with the two later ones waiting, a file read through main, the review step's settings
 * sent with the next mesh, **Use instead…** as a choice, and **Add to project** as one undo step.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CopyBuildingDialog from '../../../src/renderer/src/copybuilding/CopyBuildingDialog';
import type {
  CopyBuildingCopyInfo,
  CopyBuildingMeshRequest,
  CopyBuildingPlatform,
} from '../../../src/shared/copy-building';

afterEach(cleanup);

const COPY: CopyBuildingCopyInfo = {
  id: 'copy-1',
  name: 'Castle',
  source: { type: 'file', file_name: 'castle.litematic', format: 'litematic' },
  size: [40, 10, 20],
  origin: [20, 0, 10],
  stats: {
    size: [40, 10, 20],
    blocks: 1234,
    pieces: 2,
    states: 3,
    blockEntities: 0,
    entities: 0,
    byBlock: [],
  },
  replaced: [
    {
      from: 'minecraft:pale_oak_planks',
      to: 'minecraft:oak_planks',
      count: 120,
      why: 'not_in_target',
    },
  ],
  droppedBlockEntities: 0,
  dataVersion: 4440,
  problems: [],
};

function stand() {
  const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
  const meshes: CopyBuildingMeshRequest[] = [];
  const platform = {
    readFile: vi.fn(async () => ({ ok: true as const, copy: COPY })),
    blockColours: vi.fn(async () => ({
      available: true as const,
      blocks: ['minecraft:oak_planks', 'minecraft:spruce_planks'],
      side: new Uint8Array(6),
      top: new Uint8Array(6),
    })),
    mesh: vi.fn(async (request: CopyBuildingMeshRequest) => {
      meshes.push(request);
      const turned = (request.what as { review?: { turns?: number } }).review?.turns === 1;
      return {
        ok: true as const,
        size: COPY.size,
        pieces: [
          {
            index: 0,
            offset: [0, 0, 0] as [number, number, number],
            size: [32, 10, 20] as [number, number, number],
            quads: 1,
            positions: new Int16Array(12),
            colours: new Uint8Array(16),
          },
        ],
        next: null,
        total: { pieces: 1, quads: 1, blocks: 1234 },
        coloured: true,
        copy: turned ? { ...COPY, size: [20, 10, 40] as [number, number, number] } : COPY,
      };
    }),
    makePieces: vi.fn(async () => ({
      ok: true as const,
      building: encode({ id: 'demo:castle', kind: 'msm:building', data: { size: [40, 10, 20] } }),
      pieces: [
        encode({ id: 'demo:castle/piece_0_0_0', kind: 'minecraft:structure_template', data: {} }),
      ],
      next: null,
      total: 1,
      problems: [],
    })),
    cancel: vi.fn(async () => {}),
  };
  return { platform, meshes };
}

describe('Copy a building', () => {
  it('reads a file, follows the review settings and adds one undo step', async () => {
    const user = userEvent.setup();
    const { platform, meshes } = stand();
    const add = vi.fn(async () => ({ applied: ['copy-0', 'copy-1'], skipped: [] }));
    const onAdded = vi.fn();
    const onClose = vi.fn();
    render(
      <CopyBuildingDialog
        platform={platform as unknown as CopyBuildingPlatform}
        targetId="mc-26.3"
        namespace="demo"
        ids={['demo:castle']}
        add={add}
        onAdded={onAdded}
        onClose={onClose}
      />,
    );
    expect(screen.getByTestId('copy-building-source-world')).toHaveProperty('disabled', false);
    expect(screen.getByTestId('copy-building-source-photos').textContent).toContain(
      'Coming in this version',
    );
    expect(screen.getByTestId('copy-building-source-photos').textContent).toContain(
      'Read my photos',
    );

    await user.click(screen.getByTestId('copy-building-source-file'));
    await user.click(await screen.findByTestId('copy-building-choose-file'));
    expect(platform.readFile).toHaveBeenCalledWith(
      expect.not.objectContaining({ file: expect.anything() }),
    );

    await screen.findByTestId('copy-building-review');
    await waitFor(() => expect(meshes).toHaveLength(1));
    expect(meshes[0]?.what).toEqual({ type: 'copy', copy: 'copy-1', review: {} });
    expect(screen.getByTestId('copy-building-stats').textContent).toContain('40 × 10 × 20');
    expect(screen.getByTestId('copy-building-change').textContent).toContain('pale oak planks');

    await user.click(screen.getByTestId('copy-building-turn'));
    await waitFor(() => expect(meshes).toHaveLength(2));
    expect(meshes[1]?.what).toEqual({ type: 'copy', copy: 'copy-1', review: { turns: 1 } });
    await waitFor(() =>
      expect(screen.getByTestId('copy-building-stats').textContent).toContain('20 × 10 × 40'),
    );

    await user.click(screen.getByTestId('copy-building-use-instead'));
    await user.type(
      screen.getByLabelText('Use instead of pale oak planks'),
      'spruce_planks{Enter}',
    );
    await waitFor(() => expect(meshes).toHaveLength(3));
    expect(meshes[2]?.what).toEqual({
      type: 'copy',
      copy: 'copy-1',
      review: { turns: 1, choices: { 'minecraft:pale_oak_planks': 'minecraft:spruce_planks' } },
    });

    // The id is free of the castle already in the mod.
    expect((screen.getByTestId('copy-building-id') as HTMLInputElement).value).toBe(
      'demo:castle_2',
    );
    await user.click(screen.getByTestId('copy-building-add'));
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(platform.makePieces).toHaveBeenCalledWith(
      expect.objectContaining({
        copy: 'copy-1',
        id: 'demo:castle_2',
        review: { turns: 1, choices: { 'minecraft:pale_oak_planks': 'minecraft:spruce_planks' } },
      }),
    );
    const [items, label] = add.mock.calls[0] as unknown as [
      { op: string; elementId: string }[],
      string,
    ];
    expect(items.map((item) => item.elementId)).toEqual(['demo:castle', 'demo:castle/piece_0_0_0']);
    expect(label).toBe('Copy a building: Castle');
    expect(onAdded.mock.calls[0]?.[0]).toBe('demo:castle_2');
  });

  it('reads the file it was opened with at once, and forgets the session when closed', async () => {
    const { platform } = stand();
    const file = { name: 'tower.nbt', data: new Uint8Array([1, 2]) };
    const view = render(
      <CopyBuildingDialog
        platform={platform as unknown as CopyBuildingPlatform}
        targetId="mc-26.3"
        namespace="demo"
        ids={[]}
        start={{ source: 'file', file, notice: 'Large.' }}
        add={vi.fn()}
        onAdded={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByTestId('copy-building-review');
    expect(platform.readFile).toHaveBeenCalledWith(expect.objectContaining({ file }));
    view.unmount();
    expect(platform.cancel).toHaveBeenCalledWith(expect.objectContaining({ forget: true }));
  });
});
