// @vitest-environment happy-dom
/**
 * Live views of plugin kinds from their lowered files (ADR 0137 D12, B853): the sample plugin's
 * greeting shows the function it lowers to in the preview panel, live, with no plugin code (its
 * real `lowerGreeting`, as the worker runs it); an edit is shown again by itself, the last good
 * picture kept with "Catching up" while the newer one is made; a kind with no file the host
 * knows shows "No live preview" and is reported; a kind with nothing to see says why; a plugin
 * never replaces a built-in kind's view.
 */

import type { Element, OutputFile, Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import LiveThings from '../../../../src/renderer/src/liveviews/LiveThings';
import { liveThings } from '../../../../src/renderer/src/liveviews/live-things';
import {
  type PluginLiveViewEntry,
  type PluginLiveViewHost,
  pluginLiveViews,
  setPluginLiveViews,
} from '../../../../src/renderer/src/liveviews/plugin-views';
import {
  hasLiveView,
  isPluginLiveViewKind,
  liveViewComponent,
} from '../../../../src/renderer/src/liveviews/registry';
import type { ResourceFolders } from '../../../../src/renderer/src/preview/model-chain';
import { PreviewPanel } from '../../../../src/renderer/src/preview/PreviewPanel';
import { sampleLowerGreeting } from './sample-greeting';

/** The sample plugin's own lowering (bundled from its source, as its build does). */
const lowerGreeting = await sampleLowerGreeting();

vi.mock('../../../../src/renderer/src/liveviews/client', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../../src/renderer/src/liveviews/client')>();
  let client: InstanceType<typeof actual.LiveViewClient> | null = null;
  return {
    ...actual,
    sharedLiveViewClient: () => {
      client ??= new actual.LiveViewClient({
        createWorker: async () => {
          const { SIM_ENGINE } = await import('../../../../src/renderer/src/liveviews/worker');
          const { hostWorker } = await import('../frame/fakes');
          return hostWorker(SIM_ENGINE);
        },
      });
      return client;
    },
  };
});

beforeAll(async () => {
  // The views' lazy chunks are loaded first: a first transform can take seconds on a busy
  // machine, longer than the waits below, which are of the views, not of loading the code.
  await Promise.all([
    import('../../../../src/renderer/src/liveviews/FromFilesLiveView'),
    import('../../../../src/renderer/src/liveviews/plugin/NoLivePreview'),
  ]);
});

afterEach(() => {
  cleanup();
  setPluginLiveViews(null);
});

const target = builtInTargets[0]?.target;
if (target === undefined) throw new Error('No built-in target.');

const greeting = (message: string): Element =>
  ({
    id: 'demo:hello',
    kind: 'sample:greeting',
    data: { message, colour: 'gold' },
    formatVersion: 1,
    meta: {},
  }) as unknown as Element;

const projectWith = (...elements: Element[]): Project =>
  ({
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'demo', assets: [], elements }],
    targets: [],
    plugins: [],
    settings: {},
  }) as unknown as Project;

const entry = (kind: string, more: Partial<PluginLiveViewEntry> = {}): PluginLiveViewEntry => ({
  kind,
  pluginId: 'sample.greetings',
  pluginName: 'Greetings',
  mode: 'fromFiles',
  byDefault: true,
  ...more,
});

/** A host whose lowering is the plugin's own, as its worker runs it. */
function host(lower: (element: Element) => Promise<readonly OutputFile[]>): PluginLiveViewHost {
  return {
    lower,
    folderFor: (kind) =>
      ({ 'minecraft:function': 'function', 'minecraft:tag/function': 'tags/function' })[kind],
    folders: () => target?.folders ?? null,
    draw: async () => null,
    handCanvas: () => undefined,
    viewChannel: () => {
      throw new Error('No views here.');
    },
    context: () => null,
    running: () => true,
    subscribe: () => () => undefined,
  };
}

function panel(element: Element) {
  return (
    <PreviewPanel
      project={projectWith(element)}
      element={element}
      previewKind={undefined}
      folders={{} as unknown as ResourceFolders}
      readProjectAsset={async () => null}
      vanilla={null}
      onSetup={vi.fn()}
    />
  );
}

/** The lines of the function part. */
function functionLines(): string[] {
  const part = screen
    .getAllByTestId('live-from-files-part')
    .find((node) => node.dataset.kind === 'minecraft:function');
  if (part === undefined) return [];
  return within(part)
    .queryAllByTestId('function-view-line')
    .map((row) => row.querySelector('code')?.textContent ?? '');
}

describe('a plugin kind seen from its files', () => {
  it('shows the sample greeting as the function it lowers to, and follows an edit', async () => {
    const lower = vi.fn(async (element: Element) => lowerGreeting(element, target));
    setPluginLiveViews({ entries: [entry('sample:greeting')], host: host(lower) });
    expect(hasLiveView('sample:greeting')).toBe(true);

    const view = render(panel(greeting('Hello there')));
    await waitFor(
      () =>
        expect(functionLines()).toEqual(['tellraw @a {"text": "Hello there", "color": "gold"}']),
      { timeout: 5000 },
    );
    // Both lowered files, each in the host's own view: the function and the load tag.
    const kinds = screen.getAllByTestId('live-from-files-part').map((node) => node.dataset.kind);
    expect(kinds).toEqual(['minecraft:function', 'minecraft:tag/function']);
    // The tag laid over the project makes Try it run the function by itself.
    expect(screen.getByTestId('function-view-self-run').textContent).toContain('#minecraft:load');

    // An edit is shown again by itself.
    view.rerender(panel(greeting('Welcome back')));
    await waitFor(() =>
      expect(functionLines()).toEqual(['tellraw @a {"text": "Welcome back", "color": "gold"}']),
    );
    expect(lower).toHaveBeenCalledTimes(2);
  });

  it('keeps the last good picture with “Catching up” while a newer one is made', async () => {
    let release: (() => void) | null = null;
    const lower = vi.fn(async (element: Element) => {
      const message = (element.data as { message: string }).message;
      if (message === 'Slow') {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return lowerGreeting(element, target);
    });
    setPluginLiveViews({ entries: [entry('sample:greeting')], host: host(lower) });
    const view = render(panel(greeting('First')));
    await waitFor(() =>
      expect(functionLines()).toEqual(['tellraw @a {"text": "First", "color": "gold"}']),
    );
    view.rerender(panel(greeting('Slow')));
    await waitFor(() => expect(release).not.toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('live-catching-up').textContent).toBe('Catching up…'),
    );
    expect(functionLines()).toEqual(['tellraw @a {"text": "First", "color": "gold"}']);
    await act(async () => {
      (release as (() => void) | null)?.();
    });
    await waitFor(() =>
      expect(functionLines()).toEqual(['tellraw @a {"text": "Slow", "color": "gold"}']),
    );
    expect(screen.queryByTestId('live-catching-up')).toBeNull();
  });

  it('keeps the last good picture and says why when the plugin cannot make the newest', async () => {
    const lower = vi.fn(async (element: Element) => {
      if ((element.data as { message: string }).message === 'Broken') {
        throw new Error('The plugin stopped.');
      }
      return lowerGreeting(element, target);
    });
    setPluginLiveViews({ entries: [entry('sample:greeting')], host: host(lower) });
    const view = render(panel(greeting('Fine')));
    await waitFor(() => expect(functionLines()).toHaveLength(1));
    view.rerender(panel(greeting('Broken')));
    await waitFor(() =>
      expect(screen.getByTestId('live-catching-up').textContent).toContain('The plugin stopped.'),
    );
    expect(functionLines()).toEqual(['tellraw @a {"text": "Fine", "color": "gold"}']);
  });

  it('says “No live preview” for a kind whose files have no view, and reports it', async () => {
    const lower = async (): Promise<OutputFile[]> => [
      { path: 'assets/demo/sounds/hum.ogg', contents: new Uint8Array([1]), layer: 'resourcepack' },
    ];
    setPluginLiveViews({ entries: [entry('sample:hum')], host: host(lower) });
    const hum = { ...greeting('x'), kind: 'sample:hum' } as Element;
    render(panel(hum));
    const line = await screen.findByTestId('live-view-no-preview');
    expect(line.textContent).toContain('No live preview');
    expect(line.textContent).toContain('MSM has no view of the file it makes.');
    expect(pluginLiveViews().notes).toEqual([
      {
        pluginId: 'sample.greetings',
        kind: 'sample:hum',
        code: 'plugin.no-live-view',
        message: 'No live preview for sample:hum: MSM has no view of the file it makes.',
      },
    ]);
  });

  it('says why for a kind with nothing to see, and the Creator does not picture it', async () => {
    setPluginLiveViews({
      entries: [entry('sample:note', { mode: 'none', reason: 'It only counts things.' })],
      host: host(async () => []),
    });
    expect(hasLiveView('sample:note')).toBe(false);
    expect(isPluginLiveViewKind('sample:note')).toBe(true);
    render(panel({ ...greeting('x'), kind: 'sample:note' } as Element));
    expect((await screen.findByTestId('live-view-exempt')).textContent).toBe(
      'Nothing to see or hear here: It only counts things.',
    );
    expect(pluginLiveViews().notes).toEqual([]);
  });

  it('reports an entry that cannot be shown at once, and shows the reason', async () => {
    setPluginLiveViews({
      entries: [
        entry('sample:panel', {
          mode: 'view',
          byDefault: false,
          problem: 'Its live view names the view sample.gone, which Greetings does not have.',
        }),
      ],
      host: host(async () => []),
    });
    expect(pluginLiveViews().notes.map((note) => note.kind)).toEqual(['sample:panel']);
    render(panel({ ...greeting('x'), kind: 'sample:panel' } as Element));
    expect((await screen.findByTestId('live-view-no-preview')).textContent).toContain(
      'which Greetings does not have',
    );
  });

  it('is the same view in the Creator’s Live tab and the changeset sheet’s See it', async () => {
    setPluginLiveViews({
      entries: [entry('sample:greeting')],
      host: host(async (element) => lowerGreeting(element, target)),
    });
    const element = greeting('From a proposal');
    const project = projectWith(element);
    // Both draw `LiveThings` over the things `liveThings` picks.
    const things = liveThings(project, [element.id]);
    expect(things.map((thing) => thing.element.kind)).toEqual(['sample:greeting']);
    render(
      <LiveThings
        project={project}
        things={things}
        testId="plugin-see-it"
        vanillaAssets={null}
        mcVersion={null}
        projectRoot={null}
        onSetup={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(functionLines()).toEqual(['tellraw @a {"text": "From a proposal", "color": "gold"}']),
    );
  });

  it('never replaces a built-in kind’s view', () => {
    const before = liveViewComponent('minecraft:function');
    setPluginLiveViews({ entries: [entry('minecraft:function')], host: host(async () => []) });
    expect(isPluginLiveViewKind('minecraft:function')).toBe(false);
    expect(liveViewComponent('minecraft:function')).toBe(before);
  });
});
