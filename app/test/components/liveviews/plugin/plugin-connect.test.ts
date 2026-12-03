/**
 * The plugin registry to the live views (ADR 0137 D12, B853): each own kind of a plugin gets its
 * `liveViews` entry or `fromFiles` by default; an entry that cannot be shown carries the reason;
 * a stopped plugin keeps its entries; the registry's state changes publish only real changes; the
 * host lowers through the session and draws through `liveViewDraw` with the call context.
 */

import type { Plugin } from '@msm/plugin-api';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectPluginLiveViews,
  type PluginLiveViewSource,
  pluginLiveViewEntries,
  pluginLiveViewHost,
} from '../../../../src/renderer/src/liveviews/plugin-connect';
import {
  pluginLiveViews,
  setPluginLiveViews,
  subscribePluginLiveViews,
} from '../../../../src/renderer/src/liveviews/plugin-views';
import { hasLiveView } from '../../../../src/renderer/src/liveviews/registry';

afterEach(() => setPluginLiveViews(null));

const plugin = (id: string, kinds: string[]): Plugin =>
  ({ id, contributes: { elementKinds: kinds.map((kind) => ({ id: kind })) } }) as unknown as Plugin;

function source(input: {
  plugins: Plugin[];
  liveViews?: { pluginId: string; data: Record<string, unknown> }[];
  views?: { pluginId: string; data: Record<string, unknown> }[];
  stopped?: string[];
}) {
  const listeners = new Set<() => void>();
  const state = { ...input };
  const made = {
    get plugins() {
      return state.plugins;
    },
    get states() {
      return state.plugins.map((entry) => ({
        id: entry.id,
        name: `${entry.id} name`,
        state: 'loaded' as const,
        ...(state.stopped?.includes(entry.id)
          ? { stopped: { reason: 'off' as const, message: 'Off.' } }
          : {}),
      }));
    },
    appPoints(point: string) {
      const list = point === 'liveViews' ? state.liveViews : point === 'views' ? state.views : [];
      return (list ?? [])
        .filter((item) => !state.stopped?.includes(item.pluginId))
        .map((item) => ({ pluginId: item.pluginId, entry: { data: item.data, functions: [] } }));
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    callApp: vi.fn(async () => null),
    handCanvas: vi.fn(),
    userAction: () => 'action-1',
    reload: vi.fn(async () => undefined),
    change(patch: Partial<typeof input>) {
      Object.assign(state, patch);
      for (const listener of [...listeners]) listener();
    },
  };
  return made;
}

describe('the plugin live view entries', () => {
  it('gives every own kind its entry or fromFiles, and the reasons it cannot show', () => {
    const entries = pluginLiveViewEntries(
      source({
        plugins: [
          plugin('a.one', [
            'a:plain',
            'a:none',
            'a:quiet',
            'a:canvas',
            'a:view',
            'a:lost',
            'a:odd',
          ]),
        ],
        liveViews: [
          { pluginId: 'a.one', data: { kind: 'a:none', mode: 'none', reason: 'Only numbers.' } },
          { pluginId: 'a.one', data: { kind: 'a:quiet', mode: 'none' } },
          { pluginId: 'a.one', data: { kind: 'a:canvas', mode: 'canvas', width: 300 } },
          { pluginId: 'a.one', data: { kind: 'a:view', mode: 'view', view: 'a.live' } },
          { pluginId: 'a.one', data: { kind: 'a:lost', mode: 'view', view: 'a.panel' } },
          { pluginId: 'a.one', data: { kind: 'a:odd', mode: 'hologram' } },
        ],
        views: [
          {
            pluginId: 'a.one',
            data: { id: 'a.live', title: 'Sign', place: 'liveView', initialState: 1 },
          },
          { pluginId: 'a.one', data: { id: 'a.panel', title: 'Panel', place: 'panel' } },
        ],
      }) as never,
    );
    const by = new Map(entries.map((entry) => [entry.kind, entry]));
    expect(by.get('a:plain')).toEqual({
      kind: 'a:plain',
      pluginId: 'a.one',
      pluginName: 'a.one name',
      mode: 'fromFiles',
      byDefault: true,
    });
    expect(by.get('a:none')?.reason).toBe('Only numbers.');
    expect(by.get('a:quiet')?.problem).toBe('It says there is nothing to see but not why.');
    expect(by.get('a:canvas')).toMatchObject({ mode: 'canvas', width: 300 });
    expect(by.get('a:view')?.view).toEqual({ id: 'a.live', title: 'Sign', initialState: 1 });
    expect(by.get('a:lost')?.problem).toBe('Its view a.panel is not made for a live view.');
    expect(by.get('a:odd')?.problem).toContain('hologram');
  });

  it('keeps a stopped plugin’s entries and publishes only real changes', () => {
    const made = source({
      plugins: [plugin('b.two', ['b:sign'])],
      liveViews: [{ pluginId: 'b.two', data: { kind: 'b:sign', mode: 'canvas' } }],
    });
    const session = {
      registry: { get: () => undefined, folderFor: () => undefined },
      target: { folders: { data: {}, resource: {} } },
    };
    const published = vi.fn();
    const stopListening = subscribePluginLiveViews(published);
    const stop = connectPluginLiveViews(made as unknown as PluginLiveViewSource, session as never);
    expect(published).toHaveBeenCalledTimes(1);
    expect(hasLiveView('b:sign')).toBe(true);
    made.change({ stopped: ['b.two'] });
    // Still a canvas (it says the plugin is off), and nothing new was published.
    expect(pluginLiveViews().entries.get('b:sign')?.mode).toBe('canvas');
    expect(published).toHaveBeenCalledTimes(1);
    made.change({ stopped: [], liveViews: [] });
    expect(pluginLiveViews().entries.get('b:sign')?.mode).toBe('fromFiles');
    expect(published).toHaveBeenCalledTimes(2);
    stop();
    expect(pluginLiveViews().entries.size).toBe(0);
    stopListening();
  });

  it('lowers through the session and draws through liveViewDraw with the context', async () => {
    const made = source({ plugins: [plugin('c.three', ['c:thing'])] });
    const files = [
      { path: 'data/c/function/x.mcfunction', contents: new Uint8Array(), layer: 'datapack' },
    ];
    const target = { id: 'mc-test', folders: { data: { function: 'function' }, resource: {} } };
    const lower = vi.fn(async () => files);
    const host = pluginLiveViewHost(made as unknown as PluginLiveViewSource, {
      registry: {
        get: () => ({ lower }),
        folderFor: (kind) => (kind === 'minecraft:function' ? 'function' : undefined),
      },
      target: target as never,
    });
    const element = { id: 'c:x', kind: 'c:thing', data: {} } as never;
    expect(await host.lower(element)).toBe(files);
    expect(lower).toHaveBeenCalledWith(element, target);
    expect(host.folderFor('minecraft:function')).toBe('function');
    expect(host.folders()).toBe(target.folders);
    await host.draw('c.three', ['c:thing', 'live-1', { element, time: 5 }]);
    expect(made.callApp).toHaveBeenCalledWith('c.three', 'liveViewDraw', [
      'c:thing',
      'live-1',
      { element, time: 5 },
      { target, settings: {}, language: 'en-GB' },
    ]);
    host.handCanvas('c.three', 'live-1', 'c:thing', { width: 1 });
    expect(made.handCanvas).toHaveBeenCalledWith('c.three', 'live-1', 'c:thing', { width: 1 });
    expect(host.running('c.three')).toBe(true);
  });
});
