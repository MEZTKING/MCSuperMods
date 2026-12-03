// @vitest-environment happy-dom
/**
 * The review sheet for a plugin's changes and Things to fix's plugin rows (ADR 0137 D5, D14;
 * B847): "<plugin> wants to change n things" with one plain row per thing, See it on a thing
 * with a live view, Do it and Not now; a plugin's problem in its own words with its Fix it; a
 * suggestion as "<plugin> suggests …" with Do it and No thanks. Plain words throughout.
 */
import type { Problem, Project } from '@msm/core';
import type { Changeset } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  changeThings,
  type PluginChangeReview,
  pluginChangeItems,
} from '../../src/renderer/src/changeset/plugin-changeset';
import ChangeSheet, { thingWords } from '../../src/renderer/src/components/plugins/ChangeSheet';
import { ThingsToFix } from '../../src/renderer/src/components/ThingsToFix';
import { expectPlain } from './plain-sweep';

vi.mock('../../src/renderer/src/liveviews/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/renderer/src/liveviews/client')>();
  let client: InstanceType<typeof actual.LiveViewClient> | null = null;
  return {
    ...actual,
    sharedLiveViewClient: () => {
      client ??= new actual.LiveViewClient({
        createWorker: async () => {
          const { SIM_ENGINE } = await import('../../src/renderer/src/liveviews/worker');
          const { hostWorker } = await import('./liveviews/frame/fakes');
          return hostWorker(SIM_ENGINE);
        },
      });
      return client;
    },
  };
});

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

beforeAll(() => {
  (window as unknown as { msm: unknown }).msm = {
    minecraft: { readAsset: async () => null, readDataFiles: async () => null },
    fs: {
      readFile: async () => {
        throw new Error('not there');
      },
    },
  };
});

afterAll(() => {
  delete (window as unknown as { msm?: unknown }).msm;
});

afterEach(cleanup);

const element = (id: string, kind: string, data: unknown) => ({
  id,
  kind,
  formatVersion: 1,
  data,
  meta: { createdAt: '1970-01-01T00:00:00.000Z' },
});

const project = Object.freeze({
  formatVersion: 1,
  name: 'Demo',
  namespaces: [
    {
      name: 'demo',
      elements: [
        element('demo:old_stone', 'msm:block', {
          format: 1,
          display_name: 'Old Stone',
          model: 'demo:block/old_stone',
        }),
        element('demo:spare', 'msm:block', { format: 1, display_name: 'Spare Block' }),
      ],
      assets: [],
    },
  ],
  plugins: [],
  settings: {},
  targets: [target.id],
}) as unknown as Project;

function review(): PluginChangeReview {
  const changeset: Changeset = {
    title: 'Tidy up',
    changes: [
      {
        op: 'add' as const,
        id: 'demo:ruby_block',
        kind: 'msm:block',
        data: { format: 1, display_name: 'Ruby Block', model: 'demo:block/ruby_block' },
      },
      { op: 'rename' as const, elementId: 'demo:old_stone', to: 'demo:new_stone' },
      { op: 'remove' as const, elementId: 'demo:spare' },
    ],
  };
  const planned = pluginChangeItems(project, 'tools.board', changeset, () => true);
  if (!planned.ok) throw new Error(planned.reason);
  return {
    pluginId: 'tools.board',
    pluginName: 'Board tools',
    title: changeset.title,
    project,
    items: planned.items,
    things: changeThings(changeset),
  };
}

describe('the review sheet', () => {
  it('says what the plugin wants to change, one plain row per thing', () => {
    render(<ChangeSheet review={review()} onDone={() => undefined} />);
    const sheet = screen.getByTestId('plugin-change-sheet');
    expect(screen.getByTestId('plugin-change-sheet-heading').textContent).toBe(
      'Board tools wants to change 3 things',
    );
    expect(
      ['1', '2', '3'].map(
        (n) => screen.getByTestId(`plugin-change-sheet-thing-${n}`).firstChild?.textContent,
      ),
    ).toEqual(['Add Ruby Block', 'Rename Old Stone', 'Remove Spare Block']);
    expect(within(sheet).getByTestId('plugin-change-sheet-do').textContent).toBe('Do it');
    expect(within(sheet).getByTestId('plugin-change-sheet-not-now').textContent).toBe('Not now');
    expectPlain(sheet);
  });

  it('draws a thing with See it, and changes nothing by looking', async () => {
    const onDone = vi.fn();
    render(<ChangeSheet review={review()} onDone={onDone} />);
    fireEvent.click(screen.getByTestId('plugin-change-sheet-thing-1-see'));
    expect(await screen.findByTestId('plugin-change-sheet-see-it')).toBeTruthy();
    // A removed thing has nothing to draw.
    expect(screen.queryByTestId('plugin-change-sheet-thing-3-see')).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('answers Do it and Not now', () => {
    const onDone = vi.fn();
    render(<ChangeSheet review={review()} onDone={onDone} />);
    fireEvent.click(screen.getByTestId('plugin-change-sheet-do'));
    expect(onDone).toHaveBeenLastCalledWith(true);
    cleanup();
    render(<ChangeSheet review={review()} onDone={onDone} />);
    fireEvent.click(screen.getByTestId('plugin-change-sheet-not-now'));
    expect(onDone).toHaveBeenLastCalledWith(false);
  });

  it('counts the rows past the first two hundred', () => {
    const many: Changeset = {
      title: 'Many',
      changes: Array.from({ length: 205 }, (_, index) => ({
        op: 'add' as const,
        id: `demo:extra_${index}` as const,
        kind: 'msm:block',
        data: { format: 1 },
      })),
    };
    const planned = pluginChangeItems(project, 'tools.board', many, () => true);
    if (!planned.ok) throw new Error(planned.reason);
    render(
      <ChangeSheet
        review={{
          pluginId: 'tools.board',
          pluginName: 'Board tools',
          title: many.title,
          project,
          items: planned.items,
          things: changeThings(many),
        }}
        onDone={() => undefined}
      />,
    );
    expect(screen.getByTestId('plugin-change-sheet-more').textContent).toBe('And 5 more.');
    expect(screen.queryByTestId('plugin-change-sheet-thing-201')).toBeNull();
  });

  it('names a written file by its file name', () => {
    expect(
      thingWords(
        { key: 'f', what: 'picture', file: 'demo/textures/item/ruby.png' },
        project,
        project,
      ),
    ).toBe('Write the file ruby.png');
  });
});

describe('Things to fix, with plugins', () => {
  const problem: Problem = {
    severity: 'error',
    code: 'tools.empty-function',
    message: 'demo:old_stone is empty.',
    elementId: 'demo:old_stone' as Problem['elementId'] & string,
  };

  it('shows a plugin’s problem in its words, from it, with its Fix it', () => {
    const onPluginFix = vi.fn();
    const onFix = vi.fn();
    render(
      <ThingsToFix
        project={project}
        problems={[problem]}
        onShow={() => undefined}
        onFix={onFix}
        pluginFixes={
          new Map([
            [
              'tools.empty-function',
              {
                pluginName: 'Board tools',
                sentence: 'This function does nothing yet.',
                button: 'Add a line',
              },
            ],
          ])
        }
        onPluginFix={onPluginFix}
      />,
    );
    const row = screen.getByTestId('things-to-fix-0');
    expect(screen.getByTestId('things-to-fix-0-text').textContent).toBe(
      'This function does nothing yet. (from Board tools)',
    );
    expect(within(row).getByTestId('things-to-fix-0-show').textContent).toBe('Show me');
    const fix = within(row).getByTestId('things-to-fix-0-fix');
    expect(fix.textContent).toBe('Fix it: Add a line');
    fireEvent.click(fix);
    expect(onPluginFix).toHaveBeenCalledWith(problem);
    expect(onFix).not.toHaveBeenCalled();
    // No "Show details": the plugin's words are known.
    expect(within(row).queryByTestId('things-to-fix-0-details')).toBeNull();
    expectPlain(screen.getByTestId('things-to-fix'));
  });

  it('lists suggestions with Do it and No thanks, not as things to fix', () => {
    const onSuggestion = vi.fn();
    render(
      <ThingsToFix
        project={project}
        problems={[]}
        onShow={() => undefined}
        suggestions={[{ id: 's1', line: 'Board tools suggests add a line to the greeting.' }]}
        onSuggestion={onSuggestion}
      />,
    );
    expect(screen.getByRole('heading').textContent).toBe('Nothing to fix');
    expect(screen.getByTestId('things-to-fix-suggestion-0-text').textContent).toBe(
      'Board tools suggests add a line to the greeting.',
    );
    fireEvent.click(screen.getByTestId('things-to-fix-suggestion-0-do'));
    expect(onSuggestion).toHaveBeenLastCalledWith('s1', true);
    fireEvent.click(screen.getByTestId('things-to-fix-suggestion-0-no'));
    expect(onSuggestion).toHaveBeenLastCalledWith('s1', false);
    expectPlain(screen.getByTestId('things-to-fix'));
  });
});
