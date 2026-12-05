// @vitest-environment happy-dom

/**
 * Walk in it from the assembly view (B642, ADR 0122 D8): the structure's view asks Try it for its
 * assembly at the view's seed, and Try it loads it as the ground through the structures worker
 * (the real host and `@msm/terrain` in this thread), cut around the start piece, with "N of M
 * pieces shown" in What happened. Also from the picker: the jigsaw structures listed under One
 * of my buildings. MSM's own made-up pools; no Mojang file.
 */

import type { Element, Project } from '@msm/plugin-api';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AssemblyView from '../../../src/renderer/src/liveviews/structures/assembly/AssemblyView';
import { NOT_SET_UP_VANILLA_DATA } from '../../../src/renderer/src/liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../../../src/renderer/src/liveviews/view-prefs';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { ASSEMBLED_WORDS } from '../../../src/renderer/src/tryit/grounds';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import {
  arm,
  cross,
  element,
  hub,
  pool,
  projectOf,
} from '../liveviews/structures/assembly-fixtures';
import { fakeSession } from './tryit-fixture';

vi.mock('../../../src/renderer/src/preview/webgl', () => ({ hasWebGL: () => false }));

vi.mock(
  '../../../src/renderer/src/liveviews/structures/assembly/client',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../../src/renderer/src/liveviews/structures/assembly/client')
      >();
    let client: InstanceType<typeof actual.AssemblyClient> | null = null;
    return {
      ...actual,
      sharedAssemblyClient: () => {
        client ??= new actual.AssemblyClient({
          createWorker: async () =>
            (await import('../liveviews/structures/assembly-fixtures')).hostWorker(),
        });
        return client;
      },
    };
  },
);

beforeAll(async () => {
  await import('@msm/terrain');
}, 60_000);

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

const STRUCTURE = 'minecraft:worldgen/structure';

/** The endless lattice as a jigsaw structure: far bigger than Try it's area. */
function latticeProject(): Project {
  return projectOf(
    element('demo:lattice', STRUCTURE, {
      type: 'minecraft:jigsaw',
      start_pool: 'demo:start',
      size: 20,
      max_distance_from_center: 80,
      start_height: { absolute: 0 },
      biomes: [],
      spawn_overrides: {},
      step: 'surface_structures',
    }),
    pool('demo:start', 'demo:cross'),
    pool('demo:grid', 'demo:cross'),
    cross(),
  );
}

/** The hub and its arm as a jigsaw structure: small enough to be shown whole. */
function hubProject(): Project {
  return projectOf(
    element('demo:yard', STRUCTURE, {
      type: 'minecraft:jigsaw',
      start_pool: 'demo:start',
      size: 3,
    }),
    pool('demo:start', 'demo:hub'),
    pool('demo:arms', 'demo:arm'),
    hub(),
    arm(),
  );
}

function tryIt(project: Project) {
  const fake = fakeSession();
  fake.session.snapshot = { ...fake.session.snapshot, project };
  return render(
    <TryItView
      session={fake.session}
      root="/projects/demo"
      vanilla={null}
      readProjectAsset={async () => null}
      playAvailable
      onPlay={() => {}}
      onTestInMinecraft={() => {}}
      onSetUpVanilla={() => {}}
      worlds={null}
      webgl={false}
    />,
  );
}

const logText = (): string => screen.getByTestId('tryit-log').textContent ?? '';

describe('Walk in it from the assembly view (B642)', () => {
  it('asks Try it for the assembly at the view’s seed', async () => {
    const project = latticeProject();
    useUiStore.getState().select('demo:lattice');
    render(
      <AssemblyView
        project={project}
        element={project.namespaces[0]?.elements[0] as Element}
        vanilla={NOT_SET_UP_VANILLA_DATA}
        vanillaAssets={null}
        preferences={{ ...DEFAULT_PREFS, seed: '7' }}
        onPreferences={() => {}}
        onSetup={() => {}}
      />,
    );
    const button = screen.getByTestId('assembly-walk-in') as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false), { timeout: 15_000 });
    fireEvent.click(button);
    expect(useTryItStore.getState().groundRequest).toEqual({
      kind: 'assembled',
      structure: 'demo:lattice',
      seed: '7',
      sourceKey: null,
    });
    expect(useTryItStore.getState().open).toBe(true);
    expect(useUiStore.getState().selectedId).toBeNull();
  }, 30_000);

  it('a pool’s view has no Walk in it', async () => {
    const project = latticeProject();
    render(
      <AssemblyView
        project={project}
        element={project.namespaces[0]?.elements[1] as Element}
        vanilla={NOT_SET_UP_VANILLA_DATA}
        vanillaAssets={null}
        preferences={DEFAULT_PREFS}
        onPreferences={() => {}}
        onSetup={() => {}}
      />,
    );
    expect(screen.queryByTestId('assembly-walk-in')).toBeNull();
  });

  it('Try it loads the assembly as the ground, cut, with N of M pieces shown', async () => {
    tryIt(latticeProject());
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    useTryItStore.getState().walkInAssembled('demo:lattice', '7');
    await waitFor(
      () => expect(screen.getByTestId('tryit-state').dataset.ground).toBe('structure'),
      {
        timeout: 20_000,
      },
    );
    const text = logText();
    const shown = /(\d+) of (\d+) pieces shown/.exec(text);
    expect(shown).not.toBeNull();
    expect(Number(shown?.[1])).toBeLessThan(Number(shown?.[2]));
    expect(text).toContain('Lattice is the ground');
    expect(text).toContain(ASSEMBLED_WORDS.aboutRight);
    expect(text).toContain(ASSEMBLED_WORDS.cut);
    expect(Number(screen.getByTestId('tryit-state').dataset.blocks)).toBeGreaterThan(0);
  }, 40_000);

  it('the picker lists jigsaw structures under One of my buildings and loads one whole', async () => {
    tryIt(hubProject());
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    fireEvent.click(screen.getByTestId('tryit-ground-change'));
    fireEvent.click(await screen.findByTestId('tryit-ground-structure'));
    const radio = await screen.findByTestId('tryit-structure-jigsaw');
    expect(radio.dataset.id).toBe('demo:yard');
    fireEvent.click(radio);
    expect(screen.getByTestId('tryit-structure-jigsaw-line').textContent).toBe(
      ASSEMBLED_WORDS.aboutRight,
    );
    fireEvent.click(screen.getByTestId('tryit-ground-apply'));
    await waitFor(
      () => expect(screen.getByTestId('tryit-state').dataset.ground).toBe('structure'),
      {
        timeout: 20_000,
      },
    );
    const text = logText();
    expect(text).toContain('Yard is the ground: 2 pieces assembled');
    expect(text).not.toMatch(/pieces shown/);
    // The hub's 25 stone and the arm's 9 planks.
    expect(screen.getByTestId('tryit-state').dataset.blocks).toBe('34');
  }, 40_000);
});
