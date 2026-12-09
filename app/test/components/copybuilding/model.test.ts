/**
 * Copy a building's dialog model, the building view's bookkeeping, the import route and the
 * walks through main's channels (B1125; ADR 0145 D1, D3, D5, D7, A8).
 */
import type { Replaced } from '@msm/buildings';
import { describe, expect, it, vi } from 'vitest';
import {
  CopyClient,
  CopyRefused,
  isCancel,
  newSessionId,
} from '../../../src/renderer/src/copybuilding/client';
import {
  blockWords,
  buildingPath,
  changeItems,
  choiceKey,
  clampSpot,
  FIRST_REVIEW,
  freeBuildingId,
  idFree,
  modelAssetPath,
  modelSource,
  overOnePiece,
  reviewOf,
  validBuildingId,
} from '../../../src/renderer/src/copybuilding/dialog-model';
import {
  handOver,
  routeOf,
  splitImport,
  withBuildingFilters,
} from '../../../src/renderer/src/copybuilding/import-route';
import {
  FIRST_MODEL_SETTINGS,
  ownBlocks,
  settingsProblem,
  voxelSettings,
} from '../../../src/renderer/src/copybuilding/model/settings';
import { MeshSet, quadIndices } from '../../../src/renderer/src/copybuilding/view/mesh-set';
import type {
  CopyBuildingMeshAnswer,
  CopyBuildingMeshPiece,
  CopyBuildingPlatform,
} from '../../../src/shared/copy-building';

const piece = (index: number, quads = 1, offset: [number, number, number] = [0, 0, 0]) =>
  ({
    index,
    offset,
    size: [32, 32, 32],
    quads,
    positions: new Int16Array(quads * 12),
    colours: new Uint8Array(quads * 16),
  }) satisfies CopyBuildingMeshPiece;

describe('the building view’s bookkeeping', () => {
  it('uploads each piece once and again only after it changed', () => {
    const set = new MeshSet();
    set.put(piece(0));
    set.put(piece(1, 2, [32, 0, 0]));
    const uploaded = new Map<number, number>();
    const first = set.plan(uploaded);
    expect(first).toEqual({ upload: [0, 1], remove: [] });
    for (const index of first.upload) uploaded.set(index, set.pieces.get(index)?.version ?? -1);
    expect(set.plan(uploaded)).toEqual({ upload: [], remove: [] });
    set.put(piece(1, 3, [32, 0, 0]));
    expect(set.plan(uploaded)).toEqual({ upload: [1], remove: [] });
    expect(set.quads).toBe(4);
    expect(set.bounds()).toEqual({ min: [0, 0, 0], max: [64, 32, 32] });
  });

  it('keeps the old picture until the first piece of a new round, then drops what is gone', () => {
    const set = new MeshSet();
    set.put(piece(0));
    set.put(piece(1));
    const uploaded = new Map([
      [0, 1],
      [1, 2],
    ]);
    set.round();
    expect(set.pieces.size).toBe(2);
    set.put(piece(0));
    expect([...set.pieces.keys()]).toEqual([0]);
    expect(set.plan(uploaded)).toEqual({ upload: [0], remove: [1] });
    set.clear();
    expect(set.bounds()).toBeNull();
  });

  it('makes the quads’ indices as main leaves them out', () => {
    expect([...quadIndices(2)]).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  });
});

describe('the dialog model', () => {
  it('names a building after its copy, free of every id and piece in the mod', () => {
    expect(buildingPath('My Castle (v2).litematic')).toBe('my_castle_v2');
    expect(buildingPath('2024 house.schem')).toBe('b_2024_house');
    expect(buildingPath('!!!')).toBe('building');
    const ids = ['demo:castle', 'demo:castle_2/piece_0_0_0'];
    expect(freeBuildingId('demo', 'Castle', ids)).toBe('demo:castle_3');
    expect(idFree('demo:castle_2', ids)).toBe(false);
    expect(validBuildingId('demo:castle/keep')).toBe(true);
    expect(validBuildingId('demo:Castle')).toBe(false);
  });

  it('sends only the settings that differ from the first', () => {
    expect(reviewOf(FIRST_REVIEW)).toEqual({});
    expect(
      reviewOf({
        turns: 1,
        mirror: 'front_back',
        trim: true,
        choices: { 'x:y': 'minecraft:stone' },
      }),
    ).toEqual({
      turns: 1,
      mirror: 'front_back',
      trim: true,
      choices: { 'x:y': 'minecraft:stone' },
    });
  });

  it('keys a choice by the source block’s name, a bad state’s too', () => {
    const line = (from: string, why: Replaced['why']): Replaced => ({
      from,
      to: 'minecraft:stone',
      count: 1,
      why,
    });
    expect(choiceKey(line('mod:marble', 'other_mod'))).toBe('mod:marble');
    expect(choiceKey(line('minecraft:oak_stairs[facing=up]', 'bad_state'))).toBe(
      'minecraft:oak_stairs',
    );
    expect(blockWords('minecraft:pale_oak_planks')).toBe('pale oak planks');
  });

  it('keeps the spot inside the box and knows a box of more than one piece', () => {
    expect(clampSpot([40, -3, 2.6], [32, 10, 4])).toEqual([31, 0, 3]);
    expect(overOnePiece([32, 32, 32])).toBe(false);
    expect(overOnePiece([33, 1, 1])).toBe(true);
  });

  it('makes one undo step of the building, its pieces and the kept model', () => {
    const made = {
      building: { id: 'demo:castle', kind: 'msm:building', data: { size: [40, 4, 4] } },
      pieces: [
        { id: 'demo:castle/piece_0_0_0', kind: 'minecraft:structure_template', data: {} },
        { id: 'demo:castle/piece_1_0_0', kind: 'minecraft:structure_template', data: {} },
      ],
      problems: [],
    };
    const items = changeItems(made, {
      path: modelAssetPath('Castle.GLB'),
      bytes: new Uint8Array([1]),
    });
    expect(items.map((item) => [item.op, item.elementId ?? item.asset?.path])).toEqual([
      ['create', 'demo:castle'],
      ['create', 'demo:castle/piece_0_0_0'],
      ['create', 'demo:castle/piece_1_0_0'],
      ['asset', 'buildings/castle.glb'],
    ]);
    expect(items[3]?.asset?.namespace).toBe('demo');
    expect(items.every((item) => item.accepted)).toBe(true);
    expect(() => changeItems({ ...made, building: null })).toThrow();
    expect(modelSource('buildings/castle.glb', { size: 40 })).toEqual({
      type: 'model',
      asset: 'buildings/castle.glb',
      settings: { size: 40 },
    });
  });
});

describe('a model’s settings', () => {
  it('starts hollow, 32 on the longest side, with building blocks', () => {
    expect(voxelSettings(FIRST_MODEL_SETTINGS)).toEqual({
      size: 32,
      up: 'y',
      fill: 'hollow',
      blocks: 'building_blocks',
    });
  });

  it('brings the size into range and reads the user’s own blocks', () => {
    expect(voxelSettings({ ...FIRST_MODEL_SETTINGS, size: 999 }).size).toBe(256);
    expect(voxelSettings({ ...FIRST_MODEL_SETTINGS, size: Number.NaN }).size).toBe(32);
    expect(ownBlocks('stone, Oak_Planks\nmod:marble bad!word')).toEqual([
      'minecraft:stone',
      'minecraft:oak_planks',
      'mod:marble',
    ]);
    expect(settingsProblem({ ...FIRST_MODEL_SETTINGS, blocks: 'mine', mine: '' })).not.toBeNull();
    expect(
      voxelSettings({ ...FIRST_MODEL_SETTINGS, blocks: 'mine', mine: 'stone' }).blocks,
    ).toEqual(['minecraft:stone']);
  });
});

describe('Import Structure…’s route', () => {
  it('sends other tools’ files and large structures to main', () => {
    expect(routeOf('castle.litematic', 10)).toBe('main');
    expect(routeOf('old.SCHEMATIC', 10)).toBe('main');
    expect(routeOf('bedrock.mcstructure', 10)).toBe('main');
    expect(routeOf('big.nbt', 2 * 1024 * 1024)).toBe('main');
    expect(routeOf('small.schem', 1000)).toBe('check');
    expect(routeOf('model.bbmodel', 10)).toBe('importers');
  });

  it('adds the new files to the picker’s first filter', () => {
    expect(
      withBuildingFilters([
        { name: 'All', extensions: ['nbt', 'schem'] },
        { name: 'NBT', extensions: ['nbt'] },
      ]),
    ).toEqual([
      { name: 'All', extensions: ['nbt', 'schem', 'litematic', 'schematic', 'mcstructure'] },
      { name: 'NBT', extensions: ['nbt'] },
    ]);
  });

  it('opens a small structure here and sends one larger than a piece to main', async () => {
    const sizes: Record<string, number[]> = { 'hut.nbt': [8, 6, 8], 'tower.nbt': [16, 40, 16] };
    const importer = {
      pluginId: 'test',
      importer: { id: 'nbt', displayName: 'NBT', extensions: ['nbt'], import: vi.fn() },
      run: vi.fn(async (file: { name: string }) => ({
        elements: [
          { id: 'demo:x', kind: 'minecraft:structure_template', data: { size: sizes[file.name] } },
        ],
        assets: [],
        problems: [],
      })),
    };
    const file = (name: string) => ({ name, data: new Uint8Array(4) });
    const split = await splitImport(
      [file('hut.nbt'), file('tower.nbt'), file('castle.litematic')],
      // biome-ignore lint/suspicious/noExplicitAny: a stand-in importer
      [importer as any],
      'demo',
      // biome-ignore lint/suspicious/noExplicitAny: the importer ignores the target here
      {} as any,
    );
    expect(split.main?.name).toBe('tower.nbt');
    expect(split.waiting).toEqual(['castle.litematic']);
    expect(split.rest.map((one) => one.name)).toEqual(['hut.nbt']);
    const importRest = vi.fn(async () => ({ imported: ['demo:hut'], problems: [] }));
    const handed = await handOver(split, importRest);
    expect(importRest).toHaveBeenCalledWith([file('hut.nbt')]);
    expect(handed.file?.name).toBe('tower.nbt');
    expect(handed.importOpen).toContain('castle.litematic');
  });
});

/** A platform whose `mesh` and `makePieces` answer from lists. */
function fakePlatform(meshes: CopyBuildingMeshAnswer[], made: unknown[] = []) {
  const encoder = new TextEncoder();
  const platform = {
    mesh: vi.fn(async () => meshes.shift() as CopyBuildingMeshAnswer),
    makePieces: vi.fn(async () => made.shift()),
    cancel: vi.fn(async () => {}),
  };
  return { platform: platform as unknown as CopyBuildingPlatform & typeof platform, encoder };
}

const meshPart = (
  pieces: CopyBuildingMeshPiece[],
  next: number | null,
): CopyBuildingMeshAnswer => ({
  ok: true,
  size: [64, 32, 32],
  pieces,
  next,
  total: { pieces: 2, quads: 2, blocks: 2 },
  coloured: false,
});

describe('the walks through main’s channels', () => {
  it('asks mesh again from next until it is null, with the context once', async () => {
    const { platform } = fakePlatform([meshPart([piece(0)], 1), meshPart([piece(1)], null)]);
    const client = new CopyClient(platform, 'mc-26.3', { fullBlocks: ['demo:marble'] }, 'test-1');
    const got: number[] = [];
    await client.meshAll({ type: 'copy', copy: 'c1' }, (part) =>
      got.push(...part.pieces.map((one) => one.index)),
    );
    expect(got).toEqual([0, 1]);
    const calls = platform.mesh.mock.calls as unknown as [Record<string, unknown>][];
    expect(calls[0]?.[0]).toMatchObject({
      session: 'test-1',
      context: { fullBlocks: ['demo:marble'] },
    });
    expect(calls[1]?.[0]).toMatchObject({ from: 1 });
    expect(calls[1]?.[0]).not.toHaveProperty('context');
  });

  it('sends a piece’s contents once when main lacks them, then keys alone', async () => {
    const { platform } = fakePlatform([
      { ok: false, missing: ['a'], problems: [] },
      meshPart([piece(0)], 1),
      meshPart([piece(1)], null),
    ]);
    const client = new CopyClient(platform, 'mc-26.3');
    const data = new Uint8Array([7]);
    await client.meshAll(
      {
        type: 'pieces',
        size: [64, 32, 32],
        pieces: [
          { key: 'a', offset: [0, 0, 0] },
          { key: 'b', offset: [32, 0, 0] },
        ],
      },
      () => {},
      { pieceData: (key) => (key === 'a' ? data : undefined) },
    );
    const calls = platform.mesh.mock.calls as unknown as [{ what: { pieces: unknown[] } }][];
    expect(calls[1]?.[0].what.pieces).toEqual([
      { key: 'a', offset: [0, 0, 0], data },
      { key: 'b', offset: [32, 0, 0] },
    ]);
    expect(calls[2]?.[0].what.pieces).toEqual([
      { key: 'a', offset: [0, 0, 0] },
      { key: 'b', offset: [32, 0, 0] },
    ]);
  });

  it('stops a walk a newer one replaced, and refuses in main’s sentences', async () => {
    const { platform } = fakePlatform([meshPart([piece(0)], 1)]);
    const client = new CopyClient(platform, 'mc-26.3');
    const onPart = vi.fn();
    await client.meshAll({ type: 'copy', copy: 'c1' }, onPart, { current: () => false });
    expect(onPart).not.toHaveBeenCalled();
    const refusing = fakePlatform([
      { ok: false, problems: [{ severity: 'error', code: 'x', message: 'Too big.' }] },
    ]);
    await expect(
      new CopyClient(refusing.platform, 'mc-26.3').meshAll({ type: 'copy', copy: 'c1' }, () => {}),
    ).rejects.toEqual(new CopyRefused(['Too big.']));
  });

  it('collects the elements of makePieces over its parts', async () => {
    const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
    const { platform } = fakePlatform(
      [],
      [
        {
          ok: true,
          building: encode({ id: 'demo:b', kind: 'msm:building', data: {} }),
          pieces: [encode({ id: 'demo:b/piece_0_0_0', kind: 'k', data: {} })],
          next: 1,
          total: 2,
          problems: [],
        },
        {
          ok: true,
          building: null,
          pieces: [encode({ id: 'demo:b/piece_1_0_0', kind: 'k', data: {} })],
          next: null,
          total: 2,
          problems: [],
        },
      ],
    );
    const progress = vi.fn();
    const made = await new CopyClient(platform, 'mc-26.3').makeAll(
      { copy: 'c1', id: 'demo:b' },
      progress,
    );
    expect(made.building?.id).toBe('demo:b');
    expect(made.pieces.map((one) => one.id)).toEqual(['demo:b/piece_0_0_0', 'demo:b/piece_1_0_0']);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it('tells a cancel from a failure and makes session ids main accepts', () => {
    expect(isCancel(new Error('copyBuilding.cancelled: the job was stopped'))).toBe(true);
    expect(
      isCancel(new Error("Error invoking remote method 'x': copyBuilding.cancelled: stopped")),
    ).toBe(true);
    expect(isCancel(new Error('Something else'))).toBe(false);
    expect(newSessionId()).toMatch(/^[A-Za-z0-9_.:-]{1,64}$/);
  });
});
