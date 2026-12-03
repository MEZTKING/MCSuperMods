import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  type AiToolResult,
  APP_PLUGIN_DEADLINES_MS,
  APP_PLUGIN_LIMITS,
  APP_POINT_NAMES,
  type AppContributions,
  type AppPointName,
  type AppSandboxArgs,
  type AppSandboxMethod,
  type AppSandboxResults,
  type ChangeSetChange,
  type Changeset,
  type Command,
  type CommandContext,
  type CommandPlacement,
  type CommandResult,
  type DevStateContribution,
  definePlugin,
  type ElementMeta,
  EXPERIMENTAL_POINTS,
  HOST_CALL_PERMISSIONS,
  type HookEvent,
  type HookName,
  type HostCallArgs,
  type HostCallName,
  type HostCallResults,
  type LayoutCondition,
  type LayoutDisplay,
  type LayoutItem,
  type LayoutWidget,
  type LiveViewMode,
  PLUGIN_PERMISSION_CODES,
  type PluginContext,
  type PluginContributions,
  type PluginDataFile,
  type PluginPermission,
  type PluginPermissionCode,
  SANDBOX_PROTOCOL_VERSION,
  THEME_TOKEN_NAMES,
  type ThemeTokenName,
  type TryItAction,
  VIEW_KIT_VERSION,
  VIEW_NODE_TYPES,
  type ViewEvent,
  type ViewNode,
  type ViewNodeType,
  type ViewPatch,
  type ViewPlace,
  type ViewUpdate,
} from '../src/index';
import { appExamplePlugin } from './app-example-plugin';

describe('the app surface (1.31.0, ADR 0137)', () => {
  it('adds fifteen optional points to PluginContributions', () => {
    expect(APP_POINT_NAMES).toHaveLength(15);
    expect(new Set(APP_POINT_NAMES).size).toBe(15);
    expectTypeOf<AppPointName>().toEqualTypeOf<
      | 'commands'
      | 'shortcuts'
      | 'homeRows'
      | 'settingsPages'
      | 'studioLayouts'
      | 'studioSections'
      | 'views'
      | 'liveViews'
      | 'fixes'
      | 'aiTools'
      | 'themes'
      | 'tryItTools'
      | 'exportSteps'
      | 'hooks'
      | 'text'
    >();
    expectTypeOf<PluginContributions>().toExtend<AppContributions>();
    // Every point is optional: an empty contributions object and a 1.30.0-shaped one fit.
    const empty: PluginContributions = {};
    const older: PluginContributions = { commands: [{ id: 'a.b', title: 'B', run: () => {} }] };
    expect(empty).toEqual({});
    expect(older.commands).toHaveLength(1);
    // Every new point is experimental for now (ADR 0137 D13).
    expect(EXPERIMENTAL_POINTS).toEqual(APP_POINT_NAMES);
  });

  it('accepts the example plugin with every point through definePlugin', () => {
    const contributes = appExamplePlugin.contributes;
    for (const point of APP_POINT_NAMES) {
      expect(contributes[point], point).toBeDefined();
      expect((contributes[point] as unknown[]).length, point).toBeGreaterThan(0);
    }
    expect(Object.isFrozen(appExamplePlugin)).toBe(true);
    expect(appExamplePlugin.apiVersion).toBe('^1.31.0');
  });

  it('grows Command without breaking earlier commands', async () => {
    expectTypeOf<Command['placement']>().toEqualTypeOf<readonly CommandPlacement[] | undefined>();
    expectTypeOf<CommandPlacement>().toEqualTypeOf<
      'palette' | `menu:${string}` | 'toolbar-more' | 'element-menu'
    >();
    expectTypeOf<Parameters<Command['run']>>().toEqualTypeOf<
      [context?: CommandContext | undefined]
    >();
    expectTypeOf<CommandContext>().toExtend<PluginContext>();
    expectTypeOf<CommandResult>().toEqualTypeOf<{ changeset?: Changeset; openView?: string }>();
    // A command typed against 1.30.0 (no argument, returns void or a Promise of void).
    const old: { id: string; title: string; run(): void | Promise<void> } = {
      id: 'x.old',
      title: 'Old',
      run: async () => {},
    };
    const command: Command = old;
    expect(await command.run()).toBeUndefined();
    const [add] = appExamplePlugin.contributes.commands ?? [];
    const result = await add?.run({ settings: { word: 'Hi' } } as unknown as CommandContext);
    expect(result).toMatchObject({ changeset: { title: 'Add a greeting' } });
  });

  it('types a changeset as plain data with the seven changes of ADR 0137 D5', () => {
    expectTypeOf<ChangeSetChange['op']>().toEqualTypeOf<
      'add' | 'set' | 'unset' | 'rename' | 'remove' | 'write-asset' | 'remove-asset'
    >();
    const changeset: Changeset = {
      title: 'Everything',
      changes: [
        { op: 'add', id: 'a:b', kind: 'a:k', data: {}, pluginMeta: { seen: true } },
        { op: 'set', elementId: 'a:b', path: ['x', 0], value: 1 },
        { op: 'set', elementId: 'a:b', where: 'meta', path: [], value: { on: true } },
        { op: 'unset', elementId: 'a:b', path: ['x'] },
        { op: 'rename', elementId: 'a:b', to: 'a:c' },
        { op: 'remove', elementId: 'a:c' },
        {
          op: 'write-asset',
          namespace: 'a',
          path: 'textures/item/b.png',
          mediaType: 'image/png',
          bytes: new Uint8Array(1),
        },
        { op: 'remove-asset', namespace: 'a', path: 'textures/item/b.png' },
      ],
    };
    // Structured clone keeps it whole: no functions inside.
    expect(structuredClone(changeset)).toEqual(changeset);
  });

  it('gives ElementMeta an optional plugin bag', () => {
    expectTypeOf<ElementMeta['plugins']>().toEqualTypeOf<
      Record<string, { [key: string]: import('../src/index').Json }> | undefined
    >();
    const meta: ElementMeta = { createdAt: '2026-11-25T00:00:00.000Z' };
    expect(meta.plugins).toBeUndefined();
  });

  it('lists the 23 kit nodes as a tagged union of plain data', () => {
    expect(VIEW_KIT_VERSION).toBe(1);
    expect(VIEW_NODE_TYPES).toHaveLength(23);
    expectTypeOf<ViewNodeType>().toEqualTypeOf<(typeof VIEW_NODE_TYPES)[number]>();
    expectTypeOf<ViewEvent['type']>().toEqualTypeOf<'click' | 'change'>();
    expectTypeOf<ViewPatch['op']>().toEqualTypeOf<'set' | 'insert' | 'remove'>();
    expectTypeOf<ViewPlace>().toEqualTypeOf<
      'studio' | 'section' | 'panel' | 'dialog' | 'liveView'
    >();
    const update: ViewUpdate = {
      revision: 2,
      base: 1,
      patches: [{ op: 'set', path: ['children', 0, 'text'], value: 'Hi' }],
    };
    expect(structuredClone(update)).toEqual(update);
    // Every node type of the example's board appears, and the tree is cloneable data.
    const views = appExamplePlugin.contributes.views ?? [];
    const seen = new Set<string>();
    const walk = (node: ViewNode): void => {
      seen.add(node.type);
      if ('children' in node) node.children.forEach(walk);
      if (node.type === 'Tabs') for (const tab of node.tabs) tab.children.forEach(walk);
    };
    const studio = views.find((view) => view.place === 'studio');
    const tree = studio?.render(
      {
        place: 'studio',
        state: null,
        values: {},
        canvas: async () => ({ width: 1, height: 1, getContext: () => null }),
      },
      {} as PluginContext,
    );
    walk(tree as ViewNode);
    expect([...seen].sort()).toEqual([...VIEW_NODE_TYPES].sort());
    expect(structuredClone(tree)).toEqual(tree);
  });

  it('carries the seven layout additions of spike S12', () => {
    expectTypeOf<LayoutItem['type']>().toEqualTypeOf<
      'field' | 'group' | 'note' | 'list' | 'oneOf' | 'optional'
    >();
    expectTypeOf<LayoutWidget>().toEqualTypeOf<
      'text' | 'number' | 'slider' | 'toggle' | 'choice' | 'colour' | 'thing' | 'texture'
    >();
    expectTypeOf<LayoutDisplay['type']>().toEqualTypeOf<
      'offset' | 'ticks' | 'unit' | 'defaultLeftOut' | 'emptyRemoves'
    >();
    const condition: LayoutCondition = {
      all: [{ path: '/type', oneOf: ['cube', 'slab'] }, { not: { path: '/x', present: false } }],
    };
    expect(condition).toBeDefined();
    const layout = appExamplePlugin.contributes.studioLayouts?.[0];
    const types = new Set<string>();
    const walk = (items: readonly LayoutItem[]): void => {
      for (const item of items) {
        types.add(item.type);
        if (item.shownWhen !== undefined) types.add('shownWhen');
        if (item.type === 'field' && item.choices !== undefined)
          types.add(`choices:${item.choices.from}`);
        if (item.type === 'field' && item.display !== undefined) types.add('display');
        if ('items' in item && item.items !== undefined) walk(item.items);
        if (item.type === 'oneOf') for (const shape of item.shapes) walk(shape.items ?? []);
      }
    };
    for (const section of layout?.sections ?? []) walk(section.items);
    for (const addition of [
      'shownWhen',
      'choices:facts',
      'choices:elements',
      'oneOf',
      'list',
      'display',
      'optional',
      'note',
    ]) {
      expect(types.has(addition), addition).toBe(true);
    }
  });

  it('names permissions, their host calls and the protocol', () => {
    expect(PLUGIN_PERMISSION_CODES).toHaveLength(9);
    expectTypeOf<PluginPermission>().toEqualTypeOf<
      Exclude<PluginPermissionCode, 'network'> | { code: 'network'; hosts: readonly string[] }
    >();
    expect(SANDBOX_PROTOCOL_VERSION).toBe(2);
    expectTypeOf<keyof HostCallArgs>().toEqualTypeOf<HostCallName>();
    expectTypeOf<keyof HostCallResults>().toEqualTypeOf<HostCallName>();
    expectTypeOf<keyof AppSandboxArgs>().toEqualTypeOf<AppSandboxMethod>();
    expectTypeOf<keyof AppSandboxResults>().toEqualTypeOf<AppSandboxMethod>();
    for (const permission of Object.values(HOST_CALL_PERMISSIONS)) {
      expect(PLUGIN_PERMISSION_CODES).toContain(permission);
    }
    // Every reach of the context is behind a permission; project:write, ai:tools and game:hooks
    // are checked on what a plugin returns or declares, not on a call.
    expect(new Set(Object.values(HOST_CALL_PERMISSIONS))).toEqual(
      new Set([
        'project:read',
        'assets:read',
        'storage',
        'network',
        'files:pick',
        'clipboard:write',
      ]),
    );
    expect(APP_PLUGIN_LIMITS).toMatchObject({
      viewNodes: 2000,
      messageBytes: 262144,
      projectPageSize: 100,
    });
    expect(APP_PLUGIN_DEADLINES_MS).toMatchObject({ command: 10000, viewSoft: 100, hook: 2000 });
  });

  it('types the remaining points', () => {
    expectTypeOf<HookName>().toEqualTypeOf<HookEvent['hook']>();
    expectTypeOf<LiveViewMode>().toEqualTypeOf<'fromFiles' | 'canvas' | 'view' | 'none'>();
    expectTypeOf<AiToolResult>().toEqualTypeOf<
      { data: import('../src/index').Json } | { changeset: Changeset }
    >();
    expectTypeOf<TryItAction['type']>().toEqualTypeOf<
      'place_block' | 'break_block' | 'summon' | 'run_function' | 'lightning' | 'say'
    >();
    expect(THEME_TOKEN_NAMES).toHaveLength(8);
    expectTypeOf<ThemeTokenName>().toEqualTypeOf<(typeof THEME_TOKEN_NAMES)[number]>();
    expectTypeOf<PluginDataFile>().not.toHaveProperty('views');
    expectTypeOf<PluginDataFile>().toHaveProperty('themes');
  });

  it('keeps definePlugin accepting the new points with an older range', () => {
    const plugin = definePlugin({
      id: 'x.points',
      apiVersion: '^1.0.0',
      contributes: { themes: [], hooks: [], text: [{ language: 'fr', strings: { Hi: 'Salut' } }] },
    });
    expect(plugin.contributes.text?.[0]?.language).toBe('fr');
  });
});

describe("dev mode's state handover (1.32.0)", () => {
  it('is an optional member of AppContributions, not an app point', () => {
    expectTypeOf<AppContributions['devState']>().toEqualTypeOf<DevStateContribution | undefined>();
    expectTypeOf<AppPointName>().not.toEqualTypeOf<'devState'>();
    expect(APP_POINT_NAMES).not.toContain('devState');
    expectTypeOf<AppSandboxArgs['devState']>().toEqualTypeOf<
      [op: 'save' | 'restore', value: import('../src/index').Json]
    >();
    let kept: import('../src/index').Json = null;
    const plugin = definePlugin({
      id: 'x.dev',
      apiVersion: '^1.32.0',
      contributes: {
        devState: {
          save: () => ({ count: 3 }),
          restore: (value) => {
            kept = value;
          },
        },
      },
    });
    const saved = plugin.contributes.devState?.save() ?? null;
    plugin.contributes.devState?.restore(saved);
    expect(kept).toEqual({ count: 3 });
  });
});
