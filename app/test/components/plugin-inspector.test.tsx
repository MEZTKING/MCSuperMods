// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The plugin inspector (ADR 0137 D11, B859's exit criterion): over a real plugin run by the
 * registry in the real worker bootstrap, it lists a call refused for a permission the manifest
 * does not ask for and a view whose render is slower than 100 ms, and **Copy as a report** puts
 * both in the text.
 */

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DevMode } from '../../src/renderer/src/components/plugins/dev/dev-mode';
import { InspectorPanel } from '../../src/renderer/src/components/plugins/dev/Inspector';
import type { PluginRegistry } from '../../src/renderer/src/plugins/registry';
import { startViewPlugins, viewsManifest } from './plugin-views/harness';

const registries: PluginRegistry[] = [];
afterEach(() => {
  cleanup();
  for (const registry of registries.splice(0)) registry.terminate();
});

const ID = 'test.inspect';

/** A command that reads the project without `project:read`, and a view that draws slowly. */
const BUNDLE = `defineMsmPlugin({
  id: '${ID}',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [{
      id: 'test.inspect.peek',
      title: 'Peek at the mod',
      async run(context) {
        try { await context.project.info(); } catch (error) { return null; }
        return null;
      },
    }],
    views: [{
      id: 'test.inspect.slow',
      place: 'panel',
      title: 'Slow',
      render: () => {
        const until = Date.now() + 130;
        while (Date.now() < until) {}
        return { type: 'Column', children: [{ type: 'Text', id: 'hello', text: 'Hello' }] };
      },
    }],
  },
});`;

const context = { target: { id: 'mc-test' }, settings: {}, language: 'en' } as never;

describe('the plugin inspector', () => {
  it('lists a denied call and a slow render, and copies both as a report', async () => {
    const manifest = {
      ...viewsManifest(ID, [], 'Inspected'),
      capabilities: ['views', 'commands'],
      experimental: ['views', 'commands'],
    } as unknown as ReturnType<typeof viewsManifest>;
    const registry = await startViewPlugins([{ manifest, main: BUNDLE }]);
    registries.push(registry);
    const devMode = new DevMode(registry, {});

    await registry.callApp(ID, 'command', ['test.inspect.peek', context]);
    await registry.callApp(ID, 'render', [
      'test.inspect.slow',
      'slow-1',
      { place: 'panel', state: null, values: {} },
      context,
    ]);

    const copied: string[] = [];
    act(() => devMode.open(ID));
    render(
      <InspectorPanel
        devMode={devMode}
        copy={async (text) => {
          copied.push(text);
        }}
      />,
    );

    const denied = await screen.findByTestId('inspector-denied');
    expect(denied.textContent).toContain('project.info');
    expect(denied.textContent).toContain('plugin.permission-denied');
    expect(
      within(screen.getByTestId('inspector-permissions')).getByText('project:read'),
    ).toBeTruthy();

    const messages = screen.getByTestId('inspector-message-list');
    const slow = messages.querySelectorAll('[data-slow="true"]');
    expect(slow).toHaveLength(1);
    expect(slow[0]?.textContent).toMatch(/render test\.inspect\.slow: \d+ ms of \d+ ms \(slow\)/);
    expect(messages.textContent).toContain('command test.inspect.peek');
    // The view's tree is followed from its answer.
    expect(screen.getByTestId('inspector-views').textContent).toContain(
      'test.inspect.slow · 2 nodes',
    );

    fireEvent.click(screen.getByTestId('plugin-inspector-copy'));
    await waitFor(() =>
      expect(screen.getByTestId('plugin-inspector-copied').textContent).toBe('Copied.'),
    );
    const report = copied[0] ?? '';
    expect(report).toContain(`Plugin inspector report: Inspected (${ID}) 1.0.0`);
    expect(report).toMatch(/## Denied calls\n.* project\.info: plugin\.permission-denied/);
    expect(report).toContain('1 slow, 0 late.');
    expect(report).toContain('project:read: not granted, used 0, denied 1');
    devMode.dispose();
  });
});
