// @vitest-environment happy-dom
/**
 * B890: the catalogue's **Try it** plays a game type's library example without adding it to a
 * mod. The example source (`play-request.ts` `exampleSourceOf`) builds and lowers the example in
 * memory; Try it shows it in the mod's place with "This is the example. Make this to change it.",
 * its type's round plays, the mod is not touched, and **Back to my mod** brings the mod's files
 * back.
 */
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import { libraryExamples } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { exampleSourceOf } from '../../../src/renderer/src/tryit/play-request';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { expectPlain } from '../plain-sweep';
import { fakeSession } from './tryit-fixture';

vi.mock('../../../src/renderer/src/preview/webgl', () => ({ hasWebGL: () => false }));

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

const registry = new ElementKindRegistry();
for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

/** The practice players (the preview's own player is listed as Player). */
const practice = (views: readonly { name: string }[]) =>
  views.filter((one) => one.name !== 'Player').map((one) => one.name);

const ownPaths = (files: ReadonlyMap<string, unknown>, namespace: string) =>
  [...files.keys()].filter((path) => path.startsWith(`data/${namespace}/`));

describe('Try it on a catalogue card (B890)', () => {
  it('plays the example in the mod’s place, leaves the mod alone, and goes back to it', async () => {
    const example = libraryExamples.find((one) => one.title === 'Snow Pit');
    if (example === undefined) throw new Error('no Snow Pit');
    const fake = fakeSession();
    const project = fake.session.snapshot.project;
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={() => {}}
        onTestInMinecraft={() => {}}
        worlds={null}
        webgl={false}
      />,
    );
    await waitFor(() => expect(useTryItStore.getState().area).not.toBeNull());
    const area = useTryItStore.getState().area;
    if (area === null) throw new Error('no area');
    const mine = area.files;
    const lowerings = fake.lowerings;

    act(() => {
      useTryItStore.getState().play({
        kind: 'example',
        source: exampleSourceOf(example, 'spleef', target, {
          registry,
          plugins: builtInPlugins,
        }),
      });
    });
    expect(screen.getByTestId('tryit-example-name').textContent).toBe('Snow Pit');
    expect(screen.getByTestId('tryit-example-words').textContent).toBe(
      'This is the example. Make this to change it.',
    );
    expectPlain(screen.getByTestId('tryit-example'));
    // The example's files take the area's place and its round starts with practice players.
    await waitFor(() => expect(ownPaths(area.files, 'showcase').length).toBeGreaterThan(0), {
      timeout: 20_000,
    });
    await waitFor(() => expect(practice(area.source.practice.views()).length).toBeGreaterThan(0));
    // The mod is not touched: the same project, nothing lowered again.
    expect(fake.session.snapshot.project).toBe(project);
    expect(fake.lowerings).toBe(lowerings);

    fireEvent.click(screen.getByTestId('tryit-example-leave'));
    expect(screen.queryByTestId('tryit-example')).toBeNull();
    expect(useTryItStore.getState().example).toBeNull();
    expect(area.files).toBe(mine);
    expect(ownPaths(area.files, 'showcase')).toEqual([]);
    expect(practice(area.source.practice.views())).toEqual([]);
  }, 40_000);

  it('a round of the mod’s own clears the example', () => {
    const example = libraryExamples.find((one) => one.title === 'Snow Pit');
    if (example === undefined) throw new Error('no Snow Pit');
    const source = exampleSourceOf(example, 'spleef', target, {
      registry,
      plugins: builtInPlugins,
    });
    useTryItStore.getState().play({ kind: 'example', source });
    expect(useTryItStore.getState().example).toEqual({
      starterId: 'spleef',
      exampleId: example.id,
      name: 'Snow Pit',
    });
    useTryItStore.getState().play({ kind: 'round', gameId: 'demo:spleef' });
    expect(useTryItStore.getState().example).toBeNull();
  });
});
