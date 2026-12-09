// @vitest-environment happy-dom
/**
 * The Building Studio, its live view and the places a building shows up (B1128; ADR 0145 D2,
 * D7, D12, D13, A2, A8): the model, the shared mesh walks (one piece's edit re-meshes it and its
 * neighbours only), the coarse mesh and the view test, the Studio, the element list's folding and
 * Try it's One of my buildings.
 */

import type { Element, Json, Project } from '@msm/core';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ElementSidebar, foldedPieces } from '../../src/renderer/src/components/ElementSidebar';
import { coarseMesh, outside } from '../../src/renderer/src/copybuilding/view/coarse';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { BlocksItemsStudioHostContext } from '../../src/renderer/src/studios/blocks-items/host';
import BuildingStudio, {
  makeAgain,
} from '../../src/renderer/src/studios/structures/BuildingStudio';
import { useBuildingMesh } from '../../src/renderer/src/studios/structures/building/building-mesh';
import {
  aroundOrigin,
  buildingOfPiece,
  changedPlaces,
  elementsById,
  meshSubject,
  piecesOf,
  projectContext,
  readBuilding,
  remakeItems,
  replaceTemplateItems,
  sourceWords,
  useInstead,
} from '../../src/renderer/src/studios/structures/building/model';
import type { StudioProps } from '../../src/renderer/src/studios/types';
import {
  gamesGroundFor,
  gamesProjectOf,
  groundBuildings,
} from '../../src/renderer/src/tryit/grounds';
import type {
  CopyBuildingMeshAnswer,
  CopyBuildingMeshRequest,
  CopyBuildingPlatform,
} from '../../src/shared/copy-building';
import { element } from './fixtures';

afterEach(cleanup);

/** A piece of `side` cubed, filled with `block` (and one of `other` at its corner). */
function piece(side: number, block: string, other?: string): Json {
  const blocks: number[][] = [];
  for (let y = 0; y < side; y += 1)
    for (let z = 0; z < side; z += 1)
      for (let x = 0; x < side; x += 1) blocks.push([x, y, z, other && x + y + z === 0 ? 1 : 0]);
  return {
    size: [side, side, side],
    palette: other === undefined ? [block] : [block, other],
    blocks,
    entities: [],
  };
}

/** A building of `count` pieces of 4 in a row along x, with the project around it. */
function buildingProject(count: number, extra: Element[] = []): Project {
  const pieces = Array.from({ length: count }, (_, i) =>
    element(
      `demo:castle/piece_${i}_0_0`,
      'minecraft:structure_template',
      piece(4, 'minecraft:stone', i === 0 ? 'minecraft:oak_planks' : undefined),
    ),
  );
  const building = element('demo:castle', 'msm:building', {
    size: [count * 4, 4, 4],
    origin: [Math.floor(count * 2), 0, 2],
    pieces: pieces.map((one, i) => ({ structure: one.id, offset: [i * 4, 0, 0] })),
    source: { type: 'file', file_name: 'castle.litematic', format: 'litematic' },
    replaced: [
      {
        from: 'minecraft:pale_oak_planks',
        to: 'minecraft:oak_planks',
        count: 1,
        why: 'not_in_target',
      },
    ],
  } as unknown as Json);
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-test'],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements: [building, ...pieces, ...extra], assets: [] }],
  };
}

const buildingOf = (project: Project) => project.namespaces[0]?.elements[0] as Element;

/** `project` with one element's data replaced (a new object, as an edit makes). */
function edited(project: Project, id: string, data: Json): Project {
  return {
    ...project,
    namespaces: project.namespaces.map((ns) => ({
      ...ns,
      elements: ns.elements.map((one) => (one.id === id ? { ...one, data } : one)),
    })),
  };
}

/** A fake `copyBuilding` service: keeps what it is sent by key and meshes each piece as one quad. */
function fakePlatform() {
  const known = new Set<string>();
  const requests: CopyBuildingMeshRequest[] = [];
  const mesh = vi.fn(async (request: CopyBuildingMeshRequest): Promise<CopyBuildingMeshAnswer> => {
    requests.push(request);
    const what = request.what;
    if (what.type !== 'pieces') throw new Error('pieces only');
    for (const one of what.pieces) if (one.data !== undefined) known.add(one.key);
    const missing = what.pieces.filter((one) => !known.has(one.key)).map((one) => one.key);
    if (missing.length > 0) return { ok: false, missing, problems: [] };
    const places = request.only ?? what.pieces.map((_p, i) => i);
    return {
      ok: true,
      size: what.size,
      next: null,
      total: { pieces: places.length, quads: places.length, blocks: 0 },
      coloured: true,
      pieces: places.map((index) => ({
        index,
        offset: (what.pieces[index] as { offset: [number, number, number] }).offset,
        size: [4, 4, 4],
        quads: 1,
        positions: new Int16Array(12),
        colours: new Uint8Array(16),
      })),
    };
  });
  const platform = {
    mesh,
    cancel: vi.fn(async () => {}),
    blockColours: vi.fn(async () => ({
      available: true as const,
      blocks: ['minecraft:spruce_planks'],
      side: new Uint8Array(3),
      top: new Uint8Array(3),
    })),
  } as unknown as CopyBuildingPlatform;
  return { platform, requests, mesh };
}

describe('the building model (B1128)', () => {
  it('reads a building, keys its pieces by content and asks main for each by key', () => {
    const project = buildingProject(3);
    const building = readBuilding(buildingOf(project).data);
    expect(building?.size).toEqual([12, 4, 4]);
    const pieces = piecesOf(building as NonNullable<typeof building>, elementsById(project));
    expect(pieces.map((one) => one.size)).toEqual([
      [4, 4, 4],
      [4, 4, 4],
      [4, 4, 4],
    ]);
    // The same data keeps its key; an edit makes a new one.
    const again = piecesOf(building as NonNullable<typeof building>, elementsById(project));
    expect(again.map((one) => one.key)).toEqual(pieces.map((one) => one.key));
    const after = edited(project, 'demo:castle/piece_1_0_0', piece(4, 'minecraft:dirt'));
    const changed = piecesOf(building as NonNullable<typeof building>, elementsById(after));
    expect(changed.map((one, i) => one.key === pieces[i]?.key)).toEqual([true, false, true]);
    const subject = meshSubject(building as NonNullable<typeof building>, changed);
    expect(subject.type === 'pieces' && subject.pieces.map((one) => one.offset)).toEqual([
      [0, 0, 0],
      [4, 0, 0],
      [8, 0, 0],
    ]);
    expect(readBuilding({ size: [1, 2] })).toBeNull();
  });

  it('re-meshes an edited piece and its neighbours only, and the whole building after a change of pieces', () => {
    const project = buildingProject(4);
    const building = readBuilding(buildingOf(project).data) as NonNullable<
      ReturnType<typeof readBuilding>
    >;
    const before = piecesOf(building, elementsById(project));
    const after = piecesOf(
      building,
      elementsById(edited(project, 'demo:castle/piece_2_0_0', piece(4, 'minecraft:dirt'))),
    );
    expect(changedPlaces(before, after)).toEqual([1, 2, 3]);
    expect(changedPlaces(before, before)).toEqual([]);
    expect(changedPlaces(null, after)).toBeNull();
    expect(changedPlaces(before, after.slice(0, 3))).toBeNull();
  });

  it('says where a building came from in plain words, and how Make it again starts', () => {
    expect(
      sourceWords({
        type: 'file',
        file_name: 'castle.litematic',
        format: 'litematic',
        author: 'Ann',
      }),
    ).toBe('Copied from the file castle.litematic by Ann.');
    expect(
      sourceWords({
        type: 'world',
        world_name: 'Home',
        dimension: 'minecraft:overworld',
        from: [0, 1, 2],
        to: [3, 4, 5],
      }),
    ).toBe('Copied from the world Home, 0 1 2 to 3 4 5.');
    expect(sourceWords({ type: 'model', asset: 'buildings/tower.glb', settings: {} })).toContain(
      'tower.glb',
    );
    expect(makeAgain({ type: 'model', asset: 'buildings/tower.glb', settings: {} }, 'tower')).toBe(
      'model',
    );
    const plan = makeAgain({ type: 'plan', plan: { version: 1, masses: [{}] } }, 'my house');
    expect(plan !== null && plan !== 'model' && plan.source).toBe('photos');
    expect(plan !== null && plan !== 'model' && plan.file?.name).toBe('my house.plan.json');
    expect(makeAgain(undefined, 'x')).toBeNull();
  });

  it('changes every block a Use instead… line made, as one change of the pieces and the building', () => {
    const project = buildingProject(2);
    const made = useInstead(project, buildingOf(project), 0, 'spruce_planks');
    // One oak plank in piece 0, none in piece 1: that piece and the building change.
    expect(made.blocks).toBe(1);
    expect(made.others).toBe(0);
    expect(made.items.map((one) => [one.op, one.elementId])).toEqual([
      ['update', 'demo:castle/piece_0_0_0'],
      ['update', 'demo:castle'],
    ]);
    expect(((made.items[0]?.after ?? {}) as unknown as { palette: string[] }).palette).toEqual([
      'minecraft:stone',
      'minecraft:spruce_planks',
    ]);
    expect(((made.items[1]?.after ?? {}) as unknown as { replaced: unknown[] }).replaced).toEqual([
      { from: 'minecraft:pale_oak_planks', to: 'minecraft:spruce_planks', count: 1, why: 'chosen' },
    ]);
    expect(made.items.every((one) => one.before !== undefined && one.accepted)).toBe(true);
  });

  it('puts a copy made again in the building’s place, and a one-piece copy in a structure’s place', () => {
    const project = buildingProject(3);
    const made = [
      {
        op: 'create' as const,
        elementId: 'demo:castle_2',
        kind: 'msm:building',
        after: {
          size: [8, 4, 4],
          origin: [4, 0, 2],
          pieces: [
            { structure: 'demo:castle_2/piece_0_0_0', offset: [0, 0, 0] },
            { structure: 'demo:castle_2/piece_5_0_0', offset: [4, 0, 0] },
          ],
        } as Json,
      },
      {
        op: 'create' as const,
        elementId: 'demo:castle_2/piece_0_0_0',
        kind: 'minecraft:structure_template',
        after: piece(4, 'minecraft:dirt'),
      },
      {
        op: 'create' as const,
        elementId: 'demo:castle_2/piece_5_0_0',
        kind: 'minecraft:structure_template',
        after: piece(4, 'minecraft:dirt'),
      },
    ];
    const items = remakeItems(project, buildingOf(project), made);
    expect(items.map((one) => [one.op, one.elementId])).toEqual([
      ['update', 'demo:castle'],
      ['update', 'demo:castle/piece_0_0_0'],
      ['create', 'demo:castle/piece_5_0_0'],
      ['delete', 'demo:castle/piece_1_0_0'],
      ['delete', 'demo:castle/piece_2_0_0'],
    ]);
    expect(
      ((items[0]?.after ?? {}) as unknown as { pieces: { structure: string }[] }).pieces.map(
        (one) => one.structure,
      ),
    ).toEqual(['demo:castle/piece_0_0_0', 'demo:castle/piece_5_0_0']);
    const template = element(
      'demo:house',
      'minecraft:structure_template',
      piece(2, 'minecraft:stone'),
    );
    const one = replaceTemplateItems(template, made.slice(0, 2));
    expect(one.replaced).toBe(true);
    expect(one.items.map((entry) => [entry.op, entry.elementId])).toEqual([
      ['update', 'demo:house'],
    ]);
    expect(replaceTemplateItems(template, made).replaced).toBe(false);
    expect(buildingOfPiece(project, 'demo:castle/piece_1_0_0')?.element.id).toBe('demo:castle');
    expect(buildingOfPiece(project, 'demo:house')).toBeUndefined();
  });

  it('gives main the project’s own full blocks', () => {
    const project = buildingProject(1, [
      element('demo:ruby_block', 'msm:block', {}),
      element('demo:maple_log', 'msm:block', { type: 'pillar' }),
      element('demo:ruby_slab', 'msm:block', { type: 'slab' }),
    ]);
    expect(projectContext(project)).toEqual({ fullBlocks: ['demo:maple_log', 'demo:ruby_block'] });
  });

  it('joins the part around the origin that fits Try it’s area, and says when it is cut', () => {
    const project = buildingProject(20);
    const building = readBuilding(buildingOf(project).data) as NonNullable<
      ReturnType<typeof readBuilding>
    >;
    const part = aroundOrigin(building, elementsById(project));
    expect(part.cut).toBe(true);
    expect(part.template.size).toEqual([48, 4, 4]);
    // 48 of 80 blocks across, centred on the origin at x 40: pieces 4 to 15.
    expect(part.template.blocks.length).toBe(48 * 16);
    expect(part.template.palette).toEqual(['minecraft:stone', 'minecraft:oak_planks']);
    const small = buildingProject(2);
    const whole = aroundOrigin(
      readBuilding(buildingOf(small).data) as NonNullable<ReturnType<typeof readBuilding>>,
      elementsById(small),
    );
    expect(whole.cut).toBe(false);
    expect(whole.template.blocks.length).toBe(2 * 64);
  });
});

describe('the coarse mesh and the view test (B1128)', () => {
  /** One block's six faces as the mesher makes them (counter-clockwise from outside). */
  function cube(side: number) {
    const s = side * 16;
    const faces = [
      [0, 0, 0, 0, 0, s, 0, s, s, 0, s, 0], // west
      [s, 0, 0, s, s, 0, s, s, s, s, 0, s], // east
      [0, 0, 0, s, 0, 0, s, 0, s, 0, 0, s], // down
      [0, s, 0, 0, s, s, s, s, s, s, s, 0], // up
      [0, 0, 0, 0, s, 0, s, s, 0, s, 0, 0], // north
      [0, 0, s, s, 0, s, s, s, s, 0, s, s], // south
    ];
    const colours = new Uint8Array(6 * 16).fill(200);
    return { positions: Int16Array.from(faces.flat()), colours };
  }

  it('makes one filled cell of a solid 4-block box, and two cells of an 8 by 4 by 4 one', () => {
    const one = cube(4);
    const coarse = coarseMesh([4, 4, 4], 6, one.positions, one.colours);
    expect(coarse.quads).toBe(6);
    // The up face keeps the colour, the down face is half as bright, as the mesher shades them.
    expect(Math.max(...coarse.colours)).toBe(255);
    const corners = [...coarse.positions];
    expect(Math.max(...corners)).toBe(64);
    const long = cube(4);
    const shifted = Int16Array.from(long.positions, (v, i) => (i % 3 === 0 ? v * 2 : v));
    const two = coarseMesh([8, 4, 4], 6, shifted, long.colours);
    // The end faces fill the two end cells; the long faces fall in one cell or the other.
    expect(two.quads).toBeGreaterThanOrEqual(6);
    expect(two.quads).toBeLessThanOrEqual(10);
  });

  it('leaves out a box behind the camera and keeps one in front', () => {
    // An identity view: the picture is the box from -1 to 1 on every axis.
    const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    expect(outside(m, [-0.5, -0.5, -0.5], [0.5, 0.5, 0.5])).toBe(false);
    expect(outside(m, [2, 2, 2], [3, 3, 3])).toBe(true);
    expect(outside(m, [-3, -0.2, -0.2], [-2, 0.2, 0.2])).toBe(true);
    expect(outside(m, [0.9, -5, -5], [5, 5, 5])).toBe(false);
  });
});

describe('the shared mesh (B1128)', () => {
  it('sends each piece once, then re-meshes an edited piece and its neighbours only', async () => {
    const { platform, requests } = fakePlatform();
    const first = buildingProject(4);
    const building = readBuilding(buildingOf(first).data);
    const { result, rerender } = renderHook(
      ({ project }) => useBuildingMesh('mc-test', 'demo:castle', project, building, platform),
      { initialProps: { project: first } },
    );
    await waitFor(() => expect(result.current?.set.pieces.size).toBe(4));
    // Missing at first, then sent with their contents once.
    expect(
      requests[0]?.what.type === 'pieces' &&
        requests[0].what.pieces.every((one) => one.data === undefined),
    ).toBe(true);
    expect(
      requests[1]?.what.type === 'pieces' &&
        requests[1].what.pieces.every((one) => one.data !== undefined),
    ).toBe(true);
    expect(requests[0]?.context).toEqual({ fullBlocks: [] });
    const count = requests.length;
    const versions = [...(result.current?.set.pieces.values() ?? [])].map((one) => one.version);
    const second = edited(first, 'demo:castle/piece_3_0_0', piece(4, 'minecraft:dirt'));
    rerender({ project: second });
    await waitFor(() => expect(requests.length).toBeGreaterThan(count));
    // One call: the edited piece's contents go with it, so main does not answer `missing`.
    expect(requests.length).toBe(count + 1);
    const last = requests.at(-1) as CopyBuildingMeshRequest;
    expect(last.only).toEqual([2, 3]);
    // Only the edited piece's contents went again.
    expect(
      last.what.type === 'pieces' &&
        last.what.pieces.filter((one) => one.data !== undefined).length,
    ).toBe(1);
    await waitFor(() =>
      expect(
        [...(result.current?.set.pieces.values() ?? [])].map(
          (one, i) => one.version !== versions[i],
        ),
      ).toEqual([false, false, true, true]),
    );
    // A new project with the same pieces (another element edited) asks nothing.
    const settled = requests.length;
    rerender({ project: { ...second, name: 'Demo again' } });
    expect(requests.length).toBe(settled);
  });
});

/** The props of a Studio for `element`, enough for the Building Studio. */
function studioProps(project: Project, building: Element): StudioProps {
  return {
    project,
    element: building,
    target: { id: 'mc-test' },
    form: <p>every setting</p>,
    onChange: vi.fn(),
  } as unknown as StudioProps;
}

describe('the Building Studio (B1128)', () => {
  it('lists the pieces with Open, says where it came from and applies Use instead… as one change', async () => {
    const { platform } = fakePlatform();
    (globalThis as { msm?: unknown }).msm = { copyBuilding: platform };
    const project = buildingProject(3);
    const applyChanges = vi.fn(async () => {});
    const select = vi.spyOn(useUiStore.getState(), 'select');
    render(
      <BlocksItemsStudioHostContext.Provider value={{ applyChanges } as never}>
        <BuildingStudio {...studioProps(project, buildingOf(project))} />
      </BlocksItemsStudioHostContext.Provider>,
    );
    expect(screen.getByTestId('building-source').textContent).toBe(
      'Copied from the file castle.litematic.',
    );
    expect(screen.getByTestId('building-studio-size').textContent).toContain('12 × 4 × 4 blocks');
    const opens = await screen.findAllByTestId('building-piece-open');
    expect(opens).toHaveLength(3);
    await userEvent.click(opens[1] as HTMLElement);
    expect(useUiStore.getState().selectedId).toBe('demo:castle/piece_1_0_0');
    select.mockRestore();
    await userEvent.click(screen.getByTestId('building-use-instead'));
    await userEvent.type(
      screen.getByLabelText('Use instead of oak planks'),
      'spruce_planks{Enter}',
    );
    await waitFor(() => expect(applyChanges).toHaveBeenCalledTimes(1));
    const [items, label] = applyChanges.mock.calls[0] as unknown as [
      { elementId: string }[],
      string,
    ];
    expect(items.map((one) => one.elementId)).toEqual(['demo:castle/piece_0_0_0', 'demo:castle']);
    expect(label).toBe('Use instead: spruce planks');
    // Without the host's export, the Studio says where the exports are.
    expect(screen.getByText(/More exports/)).toBeTruthy();
    delete (globalThis as { msm?: unknown }).msm;
  });
});

describe('a building in the element list and in Try it (B1128)', () => {
  it('folds a building’s pieces under its row, closed, with the count', async () => {
    const project = buildingProject(3);
    const onToggleGroup = vi.fn();
    const { rerender } = render(
      <ElementSidebar
        project={project}
        selectedId={null}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        onToggleGroup={onToggleGroup}
      />,
    );
    expect(screen.queryByTestId('element-row-demo:castle/piece_0_0_0')).toBeNull();
    expect(screen.getByTestId('element-row-demo:castle')).toBeTruthy();
    const toggle = screen.getByTestId('pieces-toggle-demo:castle');
    expect(toggle.textContent).toBe('Show its pieces (3)');
    await userEvent.click(toggle);
    expect(onToggleGroup).toHaveBeenCalledWith('demo/pieces:demo:castle');
    rerender(
      <ElementSidebar
        project={project}
        selectedId={null}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
        collapsed={new Set(['demo/pieces:demo:castle'])}
      />,
    );
    expect(screen.getByTestId('element-row-demo:castle/piece_2_0_0')).toBeTruthy();
    expect(foldedPieces(project.namespaces[0]?.elements ?? [], true).size).toBe(0);
  });

  it('opens a list with 600 folded pieces no slower than one without them', () => {
    const big = buildingProject(600);
    const none: Project = { ...big, namespaces: [{ name: 'demo', elements: [], assets: [] }] };
    const time = (project: Project) => {
      const start = performance.now();
      render(
        <ElementSidebar
          project={project}
          selectedId={null}
          onSelect={vi.fn()}
          onRemove={vi.fn()}
        />,
      );
      const took = performance.now() - start;
      cleanup();
      return took;
    };
    time(none);
    time(big);
    const empty = Math.min(time(none), time(none), time(none));
    const folded = Math.min(time(big), time(big), time(big));
    // Reported in the brief's report; here only that folding keeps it in the same range.
    expect(folded).toBeLessThan(empty + 50);
  });

  it('offers a building, not its pieces, as One of my buildings, cut to the area with its edge said', () => {
    const project = buildingProject(20);
    const games = gamesProjectOf(project);
    expect(groundBuildings(games).map((one) => one.id)).toEqual(['demo:castle']);
    const made = gamesGroundFor({ kind: 'structure', structure: 'demo:castle' }, games);
    expect(typeof made).not.toBe('string');
    const lines = typeof made === 'string' ? [] : made.plan.lines;
    expect(lines.at(-1)).toMatch(/^Keeps going in Minecraft: /);
    act(() => {});
  });
});
