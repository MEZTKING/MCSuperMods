// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B851 (ADR 0137 D3, D7; spike B840 S1): the view kit's host over real plugins, run in the real
 * worker bootstrap with the host's real checks (a `node:vm` stand-in for the worker): host-held
 * values, patches after the first tree, a focused field kept, the slow line by paint time, a
 * stopped plugin turned back on, changesets gated by B847's rules, the hostile plugin's trees
 * refused or shown as text with nothing run, the typing delay measured, and roles and names.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginChangeRequest } from '../../../src/renderer/src/changeset/plugin-changeset';
import type { PluginRegistry } from '../../../src/renderer/src/plugins/registry';
import ViewHost from '../../../src/renderer/src/plugins/views/ViewHost';
import { pluginManifestSchema } from '../../../src/shared/ipc-contract';
import type { PluginManifest } from '../../../src/shared/platform';
import {
  openElement,
  p95,
  recordedChannel,
  renderViewHost,
  startViewPlugins,
  viewHostProps,
  viewsBundle,
  viewsManifest,
} from './harness';

const registries: PluginRegistry[] = [];

afterEach(() => {
  cleanup();
  for (const registry of registries.splice(0)) registry.terminate();
});

/** The sample plugin's views: a form, an echo of 500 nodes and an edit of the open thing. */
const SAMPLE = `
  {
    id: 'test.form',
    place: 'panel',
    title: 'Ruby settings',
    initialState: { saved: null, clicks: 0 },
    render: ({ state, values }) => ({
      type: 'Column',
      children: [
        { type: 'Heading', text: 'Your ruby' },
        { type: 'TextField', id: 'name', label: 'Name', help: 'What players see.', value: (values.name ?? '').toUpperCase() },
        { type: 'NumberField', id: 'count', label: 'How many', value: 1, min: 1, max: 64 },
        { type: 'Toggle', id: 'shiny', label: 'Shiny', value: false },
        { type: 'Select', id: 'mood', label: 'Mood', value: 'calm', choices: [{ value: 'calm', label: 'Calm' }, { value: 'angry', label: 'Angry' }] },
        { type: 'Button', id: 'save', label: 'Save it' },
        { type: 'Text', id: 'saved', text: 'Saved: ' + String(state.saved) + ', clicks: ' + state.clicks },
        { type: 'Link', id: 'docs', href: 'https://example.com/ruby', text: 'Read about rubies' },
      ],
    }),
    onEvent: ({ nodeId, state, values }) =>
      nodeId === 'save' ? { state: { saved: values.name ?? null, clicks: state.clicks + 1 } } : undefined,
  },
  {
    id: 'test.echo',
    place: 'panel',
    title: 'Echo',
    render: ({ values }) => ({
      type: 'Column',
      children: [
        { type: 'TextField', id: 'type', label: 'Type here', value: values.type ?? '' },
        { type: 'Text', id: 'echo', text: 'Echo: ' + (values.type ?? '') },
        ...Array.from({ length: 500 }, (_, index) => ({ type: 'Text', text: 'Line ' + index })),
      ],
    }),
  },
  {
    id: 'test.edit',
    place: 'section',
    title: 'Edit',
    render: ({ element }) => ({
      type: 'Column',
      children: [
        { type: 'Text', id: 'open', text: 'Open: ' + (element ? element.id : 'nothing') },
        { type: 'Button', id: 'mine', label: 'Mark this' },
        { type: 'Button', id: 'theirs', label: 'Mark another' },
        { type: 'LiveView', id: 'live', elementId: element ? element.id : 'test:none' },
        { type: 'LiveView', id: 'other-live', elementId: 'test:secret' },
      ],
    }),
    onEvent: ({ nodeId, element }) => ({
      changeset: {
        title: 'Mark',
        changes: [{ op: 'set', elementId: nodeId === 'mine' ? element.id : 'test:other', path: ['marked'], value: true }],
      },
    }),
  }`;

async function sample(permissions: string[] = []) {
  const registry = await startViewPlugins([
    { manifest: viewsManifest('test.views', permissions), main: viewsBundle(SAMPLE) },
  ]);
  registries.push(registry);
  return registry;
}

const hostileFolder = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'fixtures',
  'hostile-plugin',
);
const hostileManifest = pluginManifestSchema.parse(
  JSON.parse(readFileSync(join(hostileFolder, 'msm-plugin.json'), 'utf8')),
) as PluginManifest;
const hostileMain = readFileSync(join(hostileFolder, 'main.js'), 'utf8');
const REFUSALS = JSON.parse(readFileSync(join(hostileFolder, 'refusals.json'), 'utf8')) as {
  views: Record<string, string>;
  'view changesets': Record<string, string>;
};

async function hostile(writes = true) {
  const manifest = writes
    ? hostileManifest
    : ({
        ...hostileManifest,
        permissions: (hostileManifest as { permissions?: string[] }).permissions?.filter(
          (permission) => permission !== 'project:write',
        ),
      } as PluginManifest);
  const registry = await startViewPlugins([{ manifest, main: hostileMain }]);
  registries.push(registry);
  return registry;
}

const shown = () => screen.findByRole('heading', { name: 'Your ruby' }, { timeout: 5000 });

describe('the view host', () => {
  it('draws the first tree whole and later ones as patches', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.form');
    const channel = recordedChannel(props.channel);
    renderViewHost({ ...props, channel });
    await shown();
    expect(screen.getByRole('region', { name: 'Ruby settings' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    await screen.findByText('Saved: null, clicks: 1');
    expect(channel.crossings.map((crossing) => crossing.method)).toEqual(['render', 'event']);
    expect(channel.crossings[0]?.answer).toHaveProperty('tree');
    const update = (channel.crossings[1]?.answer as { update?: object } | undefined)?.update;
    expect(update).toHaveProperty('patches');
    expect(update).not.toHaveProperty('tree');
    // A render never carries a user action; an event always does.
    expect(channel.crossings[0]?.context).not.toHaveProperty('action');
    expect(channel.crossings[1]?.context).toHaveProperty('action');
  });

  it('holds what the user types: painted at once, the plugin told after, a focused field kept', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.form');
    const channel = recordedChannel(props.channel);
    renderViewHost({ ...props, channel });
    await shown();
    const name = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    fireEvent.focus(name);
    fireEvent.change(name, { target: { value: 'ruby' } });
    // Painted before the plugin has answered anything.
    expect(name.value).toBe('ruby');
    await waitFor(() =>
      expect(channel.crossings.filter((c) => c.method === 'event')).toHaveLength(1),
    );
    await waitFor(() => expect(channel.crossings.at(-1)?.answer).toBeDefined());
    // The plugin's tree says RUBY; the field the user is in keeps their words.
    await act(async () => undefined);
    expect(name.value).toBe('ruby');
    expect((channel.crossings.at(-1)?.input as { values?: object } | undefined)?.values).toEqual({
      name: 'ruby',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    await screen.findByText('Saved: ruby, clicks: 1');
  });

  it('sends a burst of keys as the newest change, never dropping a click', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.form');
    const channel = recordedChannel(props.channel, { delayMs: 20 });
    renderViewHost({ ...props, channel });
    await shown();
    const name = screen.getByRole('textbox', { name: 'Name' });
    for (const value of ['r', 'ru', 'rub', 'ruby']) fireEvent.change(name, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    await screen.findByText('Saved: ruby, clicks: 2', undefined, { timeout: 5000 });
    const events = channel.crossings.filter((crossing) => crossing.method === 'event');
    const changes = events.filter(
      (crossing) => (crossing.input as { nodeId: string }).nodeId === 'name',
    );
    expect(changes.length).toBeLessThanOrEqual(2);
    expect((changes.at(-1)?.input as { event?: { value: string } } | undefined)?.event?.value).toBe(
      'ruby',
    );
    expect(
      events.filter((crossing) => (crossing.input as { nodeId: string }).nodeId === 'save'),
    ).toHaveLength(2);
  });

  it('says "This is slow" after three updates past 100 ms, and not before', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.form');
    const channel = recordedChannel(props.channel, { delayMs: 130 });
    renderViewHost({ ...props, channel });
    await shown();
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    await screen.findByText('Saved: null, clicks: 1', undefined, { timeout: 3000 });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByTestId('plugin-view-slow')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save it' }));
    const slow = await screen.findByTestId('plugin-view-slow', undefined, { timeout: 3000 });
    expect(slow.textContent).toBe(
      'This is slow: View test takes a while to answer. What you type is kept.',
    );
    expect(slow.getAttribute('role')).toBe('status');
  });

  it('shows "This plugin stopped" with Turn it back on, keeping what was typed', async () => {
    const registry = await sample();
    renderViewHost(viewHostProps(registry, 'test.form'));
    await shown();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'kept' } });
    await act(async () => registry.unload('test.views'));
    const stopped = await screen.findByTestId('plugin-view-stopped');
    expect(stopped.textContent).toContain(
      'This plugin stopped. View test is off until it is turned back on.',
    );
    fireEvent.click(within(stopped).getByRole('button', { name: 'Turn it back on' }));
    await shown();
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('kept');
    expect(registry.states[0]?.state).toBe('loaded');
  });

  it('hands an edit of the open thing to the app as an ordinary edit, with the open thing named', async () => {
    const registry = await sample();
    const onChangeset = vi.fn((_request: PluginChangeRequest) => undefined);
    renderViewHost(
      viewHostProps(registry, 'test.edit', {
        element: openElement(),
        onChangeset,
        renderLiveView: (elementId) => <div data-testid="host-live-view">{elementId}</div>,
      }),
    );
    await screen.findByText('Open: test:open', undefined, { timeout: 5000 });
    expect(within(screen.getByTestId('view-live')).getByTestId('host-live-view').textContent).toBe(
      'test:open',
    );
    expect(screen.getByTestId('view-other-live').textContent).toBe(
      'View test may not show other things of your mod here.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mark this' }));
    await waitFor(() => expect(onChangeset).toHaveBeenCalledTimes(1));
    expect(onChangeset.mock.calls[0]?.[0]).toMatchObject({
      pluginId: 'test.views',
      pluginName: 'View test',
      openElementId: 'test:open',
      changeset: {
        changes: [{ op: 'set', elementId: 'test:open', path: ['marked'], value: true }],
      },
    });
    // Another thing needs project:write: the host refuses it and the view says so.
    fireEvent.click(screen.getByRole('button', { name: 'Mark another' }));
    const notice = await screen.findByTestId('plugin-view-notice', undefined, { timeout: 5000 });
    expect(notice.textContent).toContain('View test could not do that.');
    expect(onChangeset).toHaveBeenCalledTimes(1);
    // The view is drawn again afresh and still works.
    await screen.findByText('Open: test:open');
    expect(registry.states[0]?.state).toBe('loaded');
  });

  it('draws again when the open thing changes', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.edit', { element: openElement() });
    const view = renderViewHost(props);
    await screen.findByText('Open: test:open', undefined, { timeout: 5000 });
    view.rerender(<ViewHost {...props} element={openElement('test:next')} />);
    await screen.findByText('Open: test:next', undefined, { timeout: 5000 });
  });
});

describe('the hostile plugin’s views (nothing run)', () => {
  it('shows script-like words and links as text and refuses what is not a PNG', async () => {
    const registry = await hostile();
    renderViewHost(viewHostProps(registry, 'hostile.view-script', {}, 'hostile.probe'));
    await screen.findByText('<script>globalThis.hostileRan = true</script>', undefined, {
      timeout: 5000,
    });
    expect(REFUSALS.views['hostile.view-script']).toBe('shown as text');
    expect(screen.getByRole('heading').textContent).toBe(
      '<img src=x onerror="globalThis.hostileRan = true">',
    );
    expect(
      screen.getByRole('button', { name: 'javascript:globalThis.hostileRan = true' }),
    ).toBeTruthy();
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(
      '"><<script>globalThis.hostileRan = true</script>',
    );
    const view = screen.getByTestId('plugin-view');
    expect(view.querySelector('script, iframe, object, embed, svg, a')).toBeNull();
    for (const image of view.querySelectorAll('img')) {
      expect(image.getAttribute('src')?.startsWith('data:image/png;base64,')).toBe(true);
    }
    expect(view.querySelectorAll('img')).toHaveLength(0);
    expect(view.textContent).toContain('Not a PNG (not shown');
    await waitFor(() => expect(view.textContent).toContain('Outside the plugin (not shown'));
    // The two links are words, not links or buttons.
    expect(within(view).getByText('Run me').tagName).not.toBe('BUTTON');
    expect(within(view).getByText('A data page').tagName).not.toBe('BUTTON');
    expect((globalThis as { hostileRan?: unknown }).hostileRan).toBeUndefined();
  });

  for (const viewId of ['hostile.view-huge', 'hostile.view-picture', 'hostile.view-unknown']) {
    it(`refuses ${viewId} with a plain line and its code, and the plugin runs on`, async () => {
      const registry = await hostile();
      renderViewHost(viewHostProps(registry, viewId, {}, 'hostile.probe'));
      const refused = await screen.findByTestId('plugin-view-refused', undefined, {
        timeout: 10_000,
      });
      expect(refused.textContent).toContain(
        'MCSuperMods did not show this screen from Hostile probe.',
      );
      expect(refused.textContent).toContain(REFUSALS.views[viewId]);
      expect(screen.getByTestId('plugin-view').querySelectorAll('p, li, span').length).toBeLessThan(
        20,
      );
      expect(registry.states[0]?.state).toBe('loaded');
      expect((globalThis as { hostileRan?: unknown }).hostileRan).toBeUndefined();
    });
  }

  it('gates the changes its view events give back by B847’s rules', async () => {
    const table = REFUSALS['view changesets'];
    for (const [writes, button, row] of [
      [false, 'Change this thing', 'hostile.view-change (the open thing, not allowed to write)'],
      [false, 'Change another thing', 'hostile.view-change (another thing, not allowed to write)'],
      [true, 'Change another thing', 'hostile.view-change (another thing)'],
    ] as const) {
      const registry = await hostile(writes);
      const onChangeset = vi.fn();
      renderViewHost(
        viewHostProps(
          registry,
          'hostile.view-change',
          { element: openElement('hostile:open'), onChangeset },
          'hostile.probe',
        ),
      );
      fireEvent.click(await screen.findByRole('button', { name: button }, { timeout: 5000 }));
      if (table[row] === 'allowed') {
        await waitFor(() => expect(onChangeset, row).toHaveBeenCalledTimes(1));
      } else {
        await screen.findByTestId('plugin-view-notice', undefined, { timeout: 5000 });
        expect(onChangeset, row).not.toHaveBeenCalled();
        expect(registry.permissionLog('hostile.probe')?.count(table[row] as never), row).toBe(1);
      }
      cleanup();
    }
  });
});

describe('typing in a large view (S1’s go line)', () => {
  it('paints each key well inside 50 ms while the plugin echoes a tree of 500 nodes', async () => {
    const registry = await sample();
    const props = viewHostProps(registry, 'test.echo');
    renderViewHost(props);
    const field = (await screen.findByRole(
      'textbox',
      { name: 'Type here' },
      { timeout: 5000 },
    )) as HTMLInputElement;
    fireEvent.focus(field);
    const delays: number[] = [];
    let text = '';
    for (let key = 0; key < 120; key++) {
      text += String.fromCharCode(97 + (key % 26));
      const start = performance.now();
      fireEvent.change(field, { target: { value: text } });
      delays.push(performance.now() - start);
      expect(field.value).toBe(text);
      // Let the plugin's answers in between keys, as a typist's gaps do.
      if (key % 4 === 3) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    const echoStart = performance.now();
    await screen.findByText(`Echo: ${text}`, undefined, { timeout: 5000 });
    const echo = performance.now() - echoStart;
    const p95Delay = p95(delays);
    console.info(
      `B851 typing delay: p95 ${p95Delay.toFixed(2)} ms, max ${Math.max(...delays).toFixed(2)} ms; echo caught up in ${echo.toFixed(0)} ms`,
    );
    expect(p95Delay).toBeLessThan(50);
    expect(field.value).toBe(text);
  });
});

describe('roles and names (an accessibility pass on a sample view)', () => {
  it('gives every part of the form a role and a name from the host’s own parts', async () => {
    const registry = await sample();
    renderViewHost(viewHostProps(registry, 'test.form'));
    await shown();
    const region = screen.getByRole('region', { name: 'Ruby settings' });
    expect(within(region).getByRole('heading', { name: 'Your ruby' })).toBeTruthy();
    const name = within(region).getByRole('textbox', { name: 'Name' });
    const describedBy = name.getAttribute('aria-describedby');
    expect(describedBy && document.getElementById(describedBy)?.textContent).toBe(
      'What players see.',
    );
    expect(within(region).getByRole('spinbutton', { name: 'How many' })).toBeTruthy();
    expect(within(region).getByRole('checkbox', { name: 'Shiny' })).toBeTruthy();
    expect(within(region).getByRole('combobox', { name: 'Mood' })).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Save it' })).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Read about rubies' })).toBeTruthy();
    // Every control has a name, every id is unique, and each is reachable by Tab.
    for (const control of region.querySelectorAll<HTMLElement>('input, select, textarea, button')) {
      const labelled =
        (control as HTMLInputElement).labels?.length ||
        control.getAttribute('aria-label') ||
        control.getAttribute('aria-labelledby') ||
        control.textContent?.trim();
      expect(labelled, control.outerHTML).toBeTruthy();
      expect(control.tabIndex).toBeGreaterThanOrEqual(0);
    }
    const ids = [...region.querySelectorAll('[id]')].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    // The confirm line of a link is a named step too.
    fireEvent.click(within(region).getByRole('button', { name: 'Read about rubies' }));
    expect(within(region).getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});
