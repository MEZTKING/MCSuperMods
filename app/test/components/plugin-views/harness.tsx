/// <reference types="node" />
/**
 * The view kit's test harness (B851), for its own tests and the places that mount views (B852,
 * B853): a plugin with views run in the real worker bootstrap and host checks (a `node:vm`
 * stand-in for the worker), a channel to one of its views that records what crossed, the
 * `ViewHost` props for it, and a kit for drawing one node alone.
 */

import type { Element, Json, ViewNode } from '@msm/plugin-api';
import { type RenderResult, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../../../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../../../src/renderer/src/plugins/registry';
import {
  registryViewChannel,
  type ViewChannel,
} from '../../../src/renderer/src/plugins/views/channel';
import type { KitHost } from '../../../src/renderer/src/plugins/views/nodes/kit';
import { NodeView, nodeList } from '../../../src/renderer/src/plugins/views/nodes/Node';
import ViewHost, { type ViewHostProps } from '../../../src/renderer/src/plugins/views/ViewHost';
import type { PluginManifest } from '../../../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from '../../helpers/plugins-fixtures';

/** A manifest (version 2) for a plugin that has views. */
export function viewsManifest(
  id = 'test.views',
  permissions: string[] = [],
  name = 'View test',
): PluginManifest {
  return {
    manifestVersion: 2,
    id,
    name,
    version: '1.0.0',
    apiVersion: '^1.31.0',
    main: 'main.js',
    schemas: [],
    capabilities: ['views'],
    experimental: ['views'],
    viewKit: 1,
    permissions,
  } as unknown as PluginManifest;
}

/** A plugin bundle whose `views` are `views` (JavaScript source of the array's items). */
export function viewsBundle(views: string, id = 'test.views'): string {
  return `defineMsmPlugin({ id: '${id}', apiVersion: '^1.31.0', contributes: { views: [${views}] } });`;
}

/** The running plugins of a test: start them, then reach their views. */
export async function startViewPlugins(
  plugins: { manifest: PluginManifest; main: string }[],
): Promise<PluginRegistry> {
  const { platform } = stubPluginsPlatform(
    plugins.map((plugin) => ({ manifest: plugin.manifest, main: plugin.main, schemas: [] })),
  );
  const registry = new PluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: vmWorkers().spawn,
    appStorage: memoryStorageBackend(),
    heartbeat: false,
  });
  await registry.loadAll();
  return registry;
}

/** What crossed a recorded channel: each request's method and its answer (or error code). */
export interface Crossing {
  method: 'render' | 'event';
  input: unknown;
  context: unknown;
  answer?: unknown;
  error?: string;
}

/** A channel that records what crosses it, with an optional delay before each answer. */
export function recordedChannel(
  channel: ViewChannel,
  options: { delayMs?: number } = {},
): ViewChannel & { crossings: Crossing[] } {
  const crossings: Crossing[] = [];
  const wait = () =>
    options.delayMs === undefined
      ? Promise.resolve()
      : new Promise((resolve) => setTimeout(resolve, options.delayMs));
  const through = async (
    method: 'render' | 'event',
    run: () => Promise<unknown>,
    input: unknown,
    context: unknown,
  ) => {
    const crossing: Crossing = { method, input, context };
    crossings.push(crossing);
    try {
      const answer = await run();
      await wait();
      crossing.answer = answer;
      return answer;
    } catch (error) {
      crossing.error = (error as { code?: string }).code ?? String(error);
      throw error;
    }
  };
  return {
    ...channel,
    crossings,
    render: (instance, input, context) =>
      through('render', () => channel.render(instance, input, context), input, context),
    event: (instance, input, context) =>
      through('event', () => channel.event(instance, input, context), input, context),
  };
}

/** The props of a `ViewHost` over a running plugin's view. */
export function viewHostProps(
  registry: PluginRegistry,
  viewId: string,
  extra: Partial<ViewHostProps> = {},
  pluginId = 'test.views',
): ViewHostProps {
  const entry = registry.appPoints('views').find((item) => item.entry.data.id === viewId);
  const data = (entry?.entry.data ?? {}) as { place?: string; title?: string; initialState?: Json };
  const state = registry.states.find((item) => item.id === pluginId);
  return {
    pluginId,
    pluginName: state?.name ?? pluginId,
    view: {
      id: viewId,
      place: (data.place ?? 'panel') as ViewHostProps['view']['place'],
      title: data.title ?? viewId,
      initialState: data.initialState,
    },
    channel: registryViewChannel(registry, pluginId, viewId),
    context: () => ({ target: { id: 'mc-test' } as never, settings: {}, language: 'en' }),
    ...extra,
  };
}

/** Draws a `ViewHost`. */
export function renderViewHost(props: ViewHostProps): RenderResult {
  return render(<ViewHost {...props} />);
}

/** An element for a view to be open on. */
export function openElement(id = 'test:open', data: Json = {}): Element {
  return { id, kind: 'test:thing', data, meta: {} } as unknown as Element;
}

/** What a {@link testKit} recorded. */
export interface KitEvent {
  type: 'change' | 'click' | 'focus' | 'canvas' | 'open';
  nodeId?: string | null;
  value?: unknown;
}

/** A kit for drawing one node alone: values held in a map, events recorded. */
export function testKit(overrides: Partial<KitHost> = {}): {
  kit: KitHost;
  events: KitEvent[];
  values: Map<string, Json>;
} {
  const values = new Map<string, Json>();
  const events: KitEvent[] = [];
  const kit: KitHost = {
    pluginId: 'test.views',
    pluginName: 'View test',
    value: (nodeId, treeValue) => (values.has(nodeId) ? (values.get(nodeId) as Json) : treeValue),
    change: (nodeId, value) => {
      values.set(nodeId, value);
      events.push({ type: 'change', nodeId, value });
    },
    click: (nodeId) => events.push({ type: 'click', nodeId }),
    focus: (nodeId) => events.push({ type: 'focus', nodeId }),
    handCanvas: (nodeId, canvas) => events.push({ type: 'canvas', nodeId, value: canvas }),
    nodes: (list, path) => nodeList(list, path, kit),
    mayShow: (elementId) => elementId === 'test:open',
    liveView: (elementId): ReactNode => <div data-testid="host-live-view">{elementId}</div>,
    readFile: async () => null,
    openLink: (url) => events.push({ type: 'open', value: url }),
    things: () => null,
    ...overrides,
  };
  return { kit, events, values };
}

/** Draws one node with a kit. */
export function renderNode(node: unknown, kit: KitHost = testKit().kit): RenderResult {
  return render(<NodeView node={node as ViewNode} kit={kit} path="" />);
}

/** A 1 by 1 PNG, as base64. */
export const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** The 95th percentile of `samples`. */
export function p95(samples: readonly number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
}
