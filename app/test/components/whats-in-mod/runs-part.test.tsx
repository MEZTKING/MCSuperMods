// @vitest-environment happy-dom
/**
 * What runs when (B1249; ADR 0151 D9), the page's part over the live views worker run in this
 * thread: the groups as a tree with each function's first plain sentence, Open (the function's
 * element, or what made it) and Run in Try it, a loop, Nothing starts this, a macro line, and the
 * part following an edit. The mod is lowered by the real lowering of MSM's built-in kinds. MSM's
 * own made-up functions only.
 */

import {
  createElement,
  createEmptyProject,
  type Element,
  type Json,
  lowerProjectAsync,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { defaultTargetId } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveViewClient } from '../../../src/renderer/src/liveviews/client';
import { SIM_ENGINE } from '../../../src/renderer/src/liveviews/worker';
import {
  functionSentence,
  mayRunFunctions,
  part,
  type RunsHost,
  type RunsSource,
  RunsView,
  runsSourceOf,
} from '../../../src/renderer/src/whats-in-mod/parts/runs.part';
import { builtInKindRegistry } from '../../helpers/shared-ids-fixture';
import { hostWorker } from '../liveviews/frame/fakes';
import { everyStarter, facts } from '../liveviews/functions/made-up-functions';

afterEach(cleanup);

const STAMP = (): string => '2026-12-11T00:00:00.000Z';

function el(id: string, kind: string, data: Json): Element {
  return createElement({ id: id as ResourceLocation, kind, data, now: STAMP });
}

/** A made-up mod of function elements and a load tag. */
function functionsMod(extra: Element[] = []): Project {
  const project = createEmptyProject('Clockwork', { targets: [defaultTargetId], plugins: [] });
  return {
    ...project,
    namespaces: [
      {
        name: 'clock',
        elements: [
          el('clock:setup', 'minecraft:function', {
            lines: [
              '# Gets the clock ready',
              'scoreboard objectives add ticks dummy',
              'function clock:wind',
            ],
          }),
          el('clock:wind', 'minecraft:function', { lines: ['say wound'] }),
          el('clock:load', 'minecraft:tag/function', { values: ['clock:setup'] }),
          ...extra,
        ],
        assets: [],
      },
    ],
  } as Project;
}

/** Lowers a mod with MSM's built-in kinds, as the window's session does. */
function source(project: Project): Promise<RunsSource> {
  const registry = builtInKindRegistry();
  return runsSourceOf(
    project,
    async (one, onLowered) =>
      (await lowerProjectAsync(one, registry, facts(), { onLowered })).files,
    facts(),
  );
}

function client(): LiveViewClient {
  return new LiveViewClient({ createWorker: () => hostWorker(SIM_ENGINE) });
}

function host(project: Project, open = vi.fn()): RunsHost {
  return {
    session: {} as RunsHost['session'],
    project,
    target: facts() as RunsHost['target'],
    open,
  };
}

async function ready(): Promise<HTMLElement> {
  const view = screen.getByTestId('whats-in-mod-runs');
  await waitFor(() => expect(view.dataset.state).toBe('ready'), { timeout: 5000 });
  return view;
}

function nodeOf(group: HTMLElement, id: string): HTMLElement {
  const found = within(group)
    .getAllByTestId('runs-node')
    .find((node) => node.dataset.function === id);
  if (found === undefined) throw new Error(`No node ${id}.`);
  return found;
}

describe('What runs when: the part (B1249)', () => {
  it('lowers function elements and finds what the load tag starts, through the real lowering', async () => {
    // The load tag element writes `#clock:load`; the game's own `#minecraft:load` names it.
    const project = functionsMod([
      el('minecraft:load', 'minecraft:tag/function', { values: ['#clock:load'] }),
    ]);
    const found = await source(project);
    expect(Object.keys(found.input.files).some((path) => path.endsWith('setup.mcfunction'))).toBe(
      true,
    );
    expect(found.owners.get('clock:setup')).toEqual({
      ref: { id: 'clock:setup', kind: 'minecraft:function' },
      madeBy: false,
    });
    const open = vi.fn();
    render(
      <RunsView
        host={host(project, open)}
        revision={1}
        source={() => source(project)}
        client={client()}
        runInTryIt={vi.fn()}
      />,
    );
    await ready();
    const load = screen.getByTestId('whats-in-mod-runs-load');
    expect(within(load).getByText('When the world loads')).toBeTruthy();
    const setup = nodeOf(load, 'clock:setup');
    expect(within(setup).getAllByTestId('runs-sentence')[0]?.textContent).toBe(
      'Gets the clock ready.',
    );
    const wind = nodeOf(setup, 'clock:wind');
    expect(wind.dataset.via).toBe('call');
    expect(within(wind).getByTestId('runs-sentence').textContent).toBe('Says “wound” in the chat.');
    await userEvent.click(within(setup).getAllByTestId('runs-open')[0] as HTMLElement);
    expect(open).toHaveBeenCalledWith({ id: 'clock:setup', kind: 'minecraft:function' });
  });

  it('opens what made a function an MSM thing writes', async () => {
    const project = functionsMod();
    const found = await runsSourceOf(
      project,
      async (_one, onLowered) => {
        const made = el('clock:made', 'minecraft:function', { lines: [] });
        const file = {
          path: `data/clock/${facts().folders.data.function}/made.mcfunction`,
          contents: new Uint8Array(),
        };
        onLowered(made, [file]);
        return [file];
      },
      facts(),
      project,
      new Map([
        [
          'minecraft:function clock:made',
          { elementId: 'clock:setup', elementKind: 'minecraft:function' },
        ],
      ]),
    );
    expect(found.owners.get('clock:made')).toEqual({
      ref: { id: 'clock:setup', kind: 'minecraft:function' },
      madeBy: true,
    });
  });

  it('shows every group of a made-up pack, a loop, Nothing starts this and a macro line', async () => {
    const project = functionsMod();
    const pack = everyStarter();
    render(
      <RunsView
        host={host(project)}
        revision={1}
        source={async () => ({ input: pack.input(), owners: new Map() })}
        client={client()}
        runInTryIt={vi.fn()}
      />,
    );
    await ready();
    for (const key of [
      'load',
      'tick',
      'reward',
      'enchantment',
      'dialog',
      'command_block',
      'later',
      'called',
      'nothing',
    ]) {
      expect(screen.getByTestId(`whats-in-mod-runs-${key}`)).toBeTruthy();
    }
    expect(screen.getAllByTestId('runs-loop')).toHaveLength(1);
    const nothing = screen.getByTestId('whats-in-mod-runs-nothing');
    expect(within(nothing).getByText('Nothing starts this')).toBeTruthy();
    expect(within(nothing).getByTestId('runs-named-later').textContent).toBe(
      'Runs a function named at the time.',
    );
    // A macro function is run from the Function editor, with its values.
    expect(within(nodeOf(nothing, 'demo:caller')).queryByTestId('runs-try')).toBeNull();
    expect(
      within(screen.getByTestId('whats-in-mod-runs-reward')).getByText(
        'When a player earns “First star”.',
      ),
    ).toBeTruthy();
  });

  it('runs a function in Try it', async () => {
    const project = functionsMod([
      el('minecraft:load', 'minecraft:tag/function', { values: ['#clock:load'] }),
    ]);
    const run = vi.fn();
    render(
      <RunsView
        host={host(project)}
        revision={1}
        source={() => source(project)}
        client={client()}
        runInTryIt={run}
      />,
    );
    await ready();
    const setup = nodeOf(screen.getByTestId('whats-in-mod-runs-load'), 'clock:setup');
    await userEvent.click(within(setup).getAllByTestId('runs-try')[0] as HTMLElement);
    expect(run).toHaveBeenCalledWith('clock:setup');
  });

  it('follows an edit: a new model reads the functions again', async () => {
    const before = functionsMod();
    const after = functionsMod([
      el('minecraft:load', 'minecraft:tag/function', { values: ['#clock:load'] }),
    ]);
    const shared = client();
    const view = render(
      <RunsView host={host(before)} revision={1} source={() => source(before)} client={shared} />,
    );
    await ready();
    expect(screen.queryByTestId('whats-in-mod-runs-load')).toBeNull();
    expect(
      within(screen.getByTestId('whats-in-mod-runs-nothing'))
        .getAllByTestId('runs-node')
        .map((node) => node.dataset.function),
    ).toEqual(['clock:setup', 'clock:wind']);
    view.rerender(
      <RunsView host={host(after)} revision={2} source={() => source(after)} client={shared} />,
    );
    await waitFor(() => expect(screen.queryByTestId('whats-in-mod-runs-load')).not.toBeNull(), {
      timeout: 5000,
    });
    expect(screen.queryByTestId('whats-in-mod-runs-nothing')).toBeNull();
  });

  it('says a mod with no functions runs nothing by itself', async () => {
    const project = functionsMod();
    render(
      <RunsView
        host={host(project)}
        revision={1}
        source={async () => ({ input: { files: {}, templates: {} }, owners: new Map() })}
        client={client()}
      />,
    );
    await ready();
    expect(screen.getByTestId('whats-in-mod-runs-none').textContent).toBe(
      'Nothing in this mod runs by itself: it has no functions.',
    );
  });

  it('says each function’s first plain sentence', () => {
    expect(
      functionSentence({ id: 'a:b', comment: 'Starts the round', macro: false, lines: 1 }),
    ).toBe('Starts the round.');
    expect(
      functionSentence({ id: 'a:b', first: 'kill @e[type=zombie]', macro: false, lines: 1 }),
    ).toMatch(/^Removes /);
    expect(functionSentence({ id: 'a:b', macro: false, lines: 0 })).toBe('Has no commands.');
  });

  it('is the page’s part 30, left out of a mod of nothing but pictures and words', () => {
    expect([part.id, part.order, part.title]).toEqual(['runs', 30, 'What runs when']);
    expect(mayRunFunctions(functionsMod())).toBe(true);
    const pictures = {
      namespaces: [{ name: 'p', elements: [el('p:block/x', 'minecraft:model', {})], assets: [] }],
    } as unknown as Project;
    expect(mayRunFunctions(pictures)).toBe(false);
  });
});
