// @vitest-environment happy-dom
import type { Modpack } from '@msm/core';
import { builtInTargets, targetById } from '@msm/targets';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExportMapDialog, {
  OPEN_MAP_WORDS,
  type OpenMapHost,
  openMapInLauncher,
  type SavedMap,
} from '../../../src/renderer/src/components/ExportMapDialog';
import { PLAIN_PLAY_WORDS } from '../../../src/renderer/src/components/instances/PlainPlay';
import { ModpackStudio } from '../../../src/renderer/src/modpacks/ModpackStudio';
import {
  MODPACK_TEST_WORDS,
  modpackTestMessage,
  offerModpackInstance,
} from '../../../src/renderer/src/modpacks/test-modpack';
import type { MapContent, ProjectSession } from '../../../src/renderer/src/session/project-session';
import type { InstanceOfferInput } from '../../../src/renderer/src/store/instances-store';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import type {
  InstanceLaunchResult,
  InstanceOpenMapRequest,
  InstancePlanResult,
  MapsPlatform,
  ModpackTestResult,
  ModpackView,
  PlatformAdapter,
} from '../../../src/shared/platform';
import { expectPlain } from '../plain-sweep';
import { planFor } from './plans';

/**
 * A modpack's and a map's own instance in the renderer (ADR 0133 D3, D6; B767): Test modpack
 * shows the offer card for `MCSuperMods Pack <name> (<mc>)` before main makes it, and the status
 * line of a saved map carries Open in my launcher, which offers the Plain instance or the map's
 * own instance and then asks main to open the map's world in it.
 */

vi.mock('../../../src/renderer/src/modpacks/build', () => ({
  buildModpackJars: vi.fn(async () => ({
    ok: true,
    problems: [],
    jars: [
      { modId: 'ruby_mod', data: new Uint8Array([1]), fileName: 'ruby_mod.jar' },
      { modId: 'golem', data: new Uint8Array([2]), fileName: 'golem.jar' },
    ],
  })),
  modpackMrpack: vi.fn(),
}));

afterEach(cleanup);
beforeEach(() => useUiStore.getState().setMessage(null));

const target = targetById('mc-26.3')?.target;
if (target === undefined) throw new Error('mc-26.3 is missing');

const JARS = [
  { modId: 'ruby_mod', data: new Uint8Array([1]) },
  { modId: 'golem', data: new Uint8Array([2]) },
];

describe('Test modpack: the card before its own instance (B767)', () => {
  it('asks main for the modpack’s plan and shows the card with “Make it and test”', async () => {
    const { plan } = planFor('mc-26.3', 'modpack');
    const instances = { plan: vi.fn(async (): Promise<InstancePlanResult> => plan) };
    const offers: InstanceOfferInput[] = [];
    const go = await offerModpackInstance(
      instances,
      async (input) => {
        offers.push(input);
        return { kind: 'made', made: {} as never };
      },
      'mc-26.3',
      'Cosy Pack',
      JARS,
    );
    expect(go).toBe(true);
    expect(instances.plan).toHaveBeenCalledWith({
      targetId: 'mc-26.3',
      action: { kind: 'modpack', name: 'Cosy Pack', modIds: ['ruby_mod', 'golem'] },
      project: { namespace: 'ruby_mod', modId: 'ruby_mod', playsWithoutMods: false },
    });
    expect(offers).toHaveLength(1);
    expect(offers[0]?.makeLabel).toBe(MODPACK_TEST_WORDS.makeLabel);
    expect(await offers[0]?.jars?.()).toEqual(JARS);
    expect(offers[0]?.locations).toBeUndefined();
  });

  it('stops when the card is closed, and says main’s words when the plan fails', async () => {
    const { plan } = planFor('mc-26.4', 'modpack');
    const cancelled = await offerModpackInstance(
      { plan: async () => plan },
      async () => ({ kind: 'cancelled' }),
      'mc-26.4',
      'Cosy Pack',
      JARS,
    );
    expect(cancelled).toBe(false);
    await expect(
      offerModpackInstance(
        { plan: async () => ({ ok: false, code: 'no-fabric', message: 'No Fabric here.' }) },
        async () => ({ kind: 'cancelled' }),
        'mc-26.4',
        'Cosy Pack',
        JARS,
      ),
    ).rejects.toThrow('No Fabric here.');
  });

  it('shows no card when the instance is there, the ask setting is off or Prism is missing', async () => {
    const offer = vi.fn(async () => ({ kind: 'cancelled' as const }));
    for (const overrides of [
      { existing: { id: 'instance:/x', name: 'MCSuperMods Pack Cosy Pack (26.3)' } },
      { ask: false },
      { launcher: null },
    ]) {
      const { plan } = planFor('mc-26.3', 'modpack', overrides);
      expect(
        await offerModpackInstance({ plan: async () => plan }, offer, 'mc-26.3', 'Cosy', JARS),
      ).toBe(true);
    }
    expect(await offerModpackInstance(null, offer, 'mc-26.3', 'Cosy', JARS)).toBe(true);
    expect(offer).not.toHaveBeenCalled();
  });

  it('says where the mods went in plain words: the instance’s name, never a folder', () => {
    const result: ModpackTestResult = {
      modsDir: '/home/me/.local/share/PrismLauncher/instances/x/minecraft/mods',
      installed: ['golem.jar', 'ruby_mod.jar', 'sodium.jar'],
      removed: ['old.jar'],
      fabricApi: 'present',
      fabricApiFile: 'fabric-api-0.1.0.jar',
      launched: true,
      note: null,
      instanceName: 'MCSuperMods Pack Cosy Pack (26.3)',
    };
    const text = modpackTestMessage(result);
    expect(text).toBe(
      "Put 3 mod(s) and Fabric's mod library into MCSuperMods Pack Cosy Pack (26.3), the modpack's own instance. Removed 1 jar(s) from earlier tests. The launcher is starting.",
    );
    expect(text).not.toContain('/');
  });

  it('runs through the dialog: the card, then runModpack with the modpack’s name', async () => {
    const modpack: Modpack = {
      formatVersion: 1,
      name: 'Cosy Pack',
      version: '1.0.0',
      targetId: 'mc-26.3',
      projects: [{ path: '../ruby' }],
      mods: [],
    };
    const view: ModpackView = {
      root: '/packs/cosy',
      modpack,
      members: [
        { path: '../ruby', root: '/projects/ruby', found: true, name: 'Ruby', targetId: 'mc-26.3' },
      ],
    };
    const modpacks = {
      list: async () => [{ root: '/packs/cosy', name: 'Cosy Pack', found: true }],
      read: async () => view,
    } as unknown as NonNullable<PlatformAdapter['modpacks']>;
    const runModpack = vi.fn(
      async (): Promise<ModpackTestResult> => ({
        modsDir: '/x/mods',
        installed: ['golem.jar', 'ruby_mod.jar'],
        removed: [],
        fabricApi: 'installed',
        fabricApiFile: 'fabric-api-0.1.0.jar',
        launched: true,
        note: null,
        instanceName: 'MCSuperMods Pack Cosy Pack (26.3)',
      }),
    );
    const { plan } = planFor('mc-26.3', 'modpack');
    let answer: 'made' | 'cancelled' = 'cancelled';
    const offer = vi.fn(async () =>
      answer === 'made'
        ? { kind: 'made' as const, made: {} as never }
        : { kind: 'cancelled' as const },
    );
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{ runModpack } as unknown as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={builtInTargets.map((entry) => entry.target)}
        currentProjectRoot={null}
        defaultTargetId="mc-26.3"
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
        instances={{ plan: async () => plan }}
        offer={offer}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-entry'));
    await user.click(await screen.findByTestId('modpack-test'));
    await waitFor(() => expect(offer).toHaveBeenCalledTimes(1));
    // Closing the card installs nothing.
    expect(runModpack).not.toHaveBeenCalled();
    answer = 'made';
    await waitFor(() =>
      expect(screen.getByTestId('modpack-test')).not.toHaveProperty('disabled', true),
    );
    await user.click(screen.getByTestId('modpack-test'));
    await waitFor(() => expect(runModpack).toHaveBeenCalledTimes(1));
    expect(runModpack).toHaveBeenCalledWith('mc-26.3', JARS, [], 'Cosy Pack');
    const message = await screen.findByTestId('modpack-message');
    await waitFor(() => expect(message.textContent).toContain('MCSuperMods Pack Cosy Pack (26.3)'));
    expectPlain(message);
  });
});

describe('Test modpack on NeoForge (ADR 0159 D6, B1414)', () => {
  it('runs a NeoForge modpack in its own instance with its own build, without the card', async () => {
    const modpack: Modpack = {
      formatVersion: 1,
      name: 'Neo Pack',
      version: '1.0.0',
      targetId: 'mc-26.4',
      projects: [{ path: '../ruby' }],
      mods: [],
      loader: 'neoforge',
      neoforge: '26.4.0.40-beta',
    };
    const view: ModpackView = {
      root: '/packs/neo',
      modpack,
      members: [
        { path: '../ruby', root: '/projects/ruby', found: true, name: 'Ruby', targetId: 'mc-26.4' },
      ],
    };
    const modpacks = {
      list: async () => [{ root: '/packs/neo', name: 'Neo Pack', found: true }],
      read: async () => view,
    } as unknown as NonNullable<PlatformAdapter['modpacks']>;
    const runModpack = vi.fn(
      async (): Promise<ModpackTestResult> => ({
        modsDir: '/x/mods',
        installed: ['golem.jar', 'ruby_mod.jar'],
        removed: [],
        fabricApi: 'present',
        fabricApiFile: '',
        launched: true,
        note: null,
        instanceName: 'MCSuperMods Pack Neo Pack (26.4)',
      }),
    );
    const offer = vi.fn();
    const plan = vi.fn();
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{ runModpack } as unknown as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={builtInTargets.map((entry) => entry.target)}
        currentProjectRoot={null}
        defaultTargetId="mc-26.4"
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
        instances={{ plan }}
        offer={offer}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-entry'));
    await user.click(await screen.findByTestId('modpack-test'));
    await waitFor(() => expect(runModpack).toHaveBeenCalledTimes(1));
    expect(runModpack).toHaveBeenCalledWith('mc-26.4', JARS, [], 'Neo Pack', [], {
      loader: 'neoforge',
      neoforge: '26.4.0.40-beta',
    });
    expect(offer).not.toHaveBeenCalled();
    expect(plan).not.toHaveBeenCalled();
  });
});

describe('Open in my launcher after Export as a map (B767)', () => {
  const report = { ok: true, problems: [], files: [] };
  const plainContent: MapContent = {
    report,
    needsJar: false,
    dataPack: { fileName: 'ruby-data.zip', data: new Uint8Array([1]) },
    resourcePack: new Uint8Array([2]),
    recordExport: async () => {},
  };
  const modContent: MapContent = {
    report,
    needsJar: true,
    jar: { modId: 'ruby_mod', data: new Uint8Array([3]) },
    recordExport: async () => {},
  };

  function saved(content: MapContent): SavedMap {
    return {
      targetId: 'mc-26.3',
      namespace: 'ruby_mod',
      mapName: 'Sky Race',
      sourceId: 'msm-play',
      worldDir: 'msm-game-ruby_mod',
      keepPlayerData: false,
      content,
    };
  }

  function host(plan: InstancePlanResult, launched: InstanceLaunchResult) {
    const notes: { kind: string; text: string }[] = [];
    const offers: InstanceOfferInput[] = [];
    const openMap = vi.fn(async (_request: InstanceOpenMapRequest) => launched);
    const value: OpenMapHost = {
      instances: { plan: vi.fn(async () => plan), openMap },
      prepare: async (input) => {
        offers.push(input);
        return { kind: 'made', made: {} as never };
      },
      notify: (message) => notes.push(message),
    };
    return { value, notes, offers, openMap };
  }

  const started: InstanceLaunchResult = { ok: true, name: 'x', launched: true, note: null };

  it('a map that needs its mod: the map’s own instance with its jar, offered first', async () => {
    const { plan } = planFor('mc-26.3', 'map');
    const h = host(plan, started);
    await openMapInLauncher(h.value, saved(modContent));
    expect(h.value.instances.plan).toHaveBeenCalledWith({
      targetId: 'mc-26.3',
      action: { kind: 'map', name: 'Sky Race' },
      project: { namespace: 'ruby_mod', modId: 'ruby_mod', playsWithoutMods: false },
    });
    expect(h.offers).toHaveLength(1);
    expect(h.offers[0]?.plan.sentences).toContain(OPEN_MAP_WORDS.modCopySentence);
    expect(await h.offers[0]?.jars?.()).toEqual([{ modId: 'ruby_mod', data: new Uint8Array([3]) }]);
    const request = h.openMap.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      mapName: 'Sky Race',
      sourceId: 'msm-play',
      worldDir: 'msm-game-ruby_mod',
      jars: [{ modId: 'ruby_mod' }],
      keepPlayerData: false,
    });
    expect(request).not.toHaveProperty('dataPack');
    expect(h.notes.at(-1)).toEqual({ kind: 'info', text: OPEN_MAP_WORDS.started });
  });

  it('a map without mods: the Plain instance with the map’s packs', async () => {
    const { plan } = planFor('mc-26.3', 'plain');
    const h = host(plan, started);
    await openMapInLauncher(h.value, saved(plainContent));
    expect(h.value.instances.plan).toHaveBeenCalledWith(
      expect.objectContaining({ action: { kind: 'plain' } }),
    );
    expect(h.offers[0]?.plan.sentences).toContain(PLAIN_PLAY_WORDS.mapCopySentence);
    expect(h.offers[0]?.jars).toBeUndefined();
    expect(h.openMap.mock.calls[0]?.[0]).toMatchObject({
      jars: [],
      dataPack: { fileName: 'ruby-data.zip' },
    });
    expect(h.notes.at(-1)).toEqual({ kind: 'info', text: PLAIN_PLAY_WORDS.mapStarted });
  });

  it('no card for an instance that is there; failures are status lines in main’s words', async () => {
    const { plan } = planFor('mc-26.3', 'map', {
      existing: { id: 'instance:/x', name: 'MCSuperMods Map Sky Race (26.3)' },
    });
    const h = host(plan, { ok: false, code: 'not-found', message: 'That world is gone.' });
    await openMapInLauncher(h.value, saved(modContent));
    expect(h.offers).toEqual([]);
    expect(h.notes.at(-1)).toEqual({ kind: 'error', text: 'That world is gone.' });

    const noPrism = host(planFor('mc-26.3', 'map', { launcher: null }).plan, started);
    await openMapInLauncher(noPrism.value, saved(modContent));
    expect(noPrism.notes).toEqual([{ kind: 'error', text: PLAIN_PLAY_WORDS.noLauncher }]);
    expect(noPrism.openMap).not.toHaveBeenCalled();
  });

  it('puts Open in my launcher on the saved map’s status line', async () => {
    const maps: MapsPlatform = {
      listWorlds: async () => [
        {
          id: 'msm-play',
          name: 'MCSuperMods Test (26.3)',
          managed: true,
          worlds: [
            { dir: 'msm-game-ruby_mod', name: 'Game', lastModified: '2026-11-22T10:00:00.000Z' },
          ],
        },
      ],
      exportMap: async (request) => ({
        path: `/out/${request.mapName}.mrpack`,
        kind: 'mrpack',
        entries: 3,
        leftOut: [],
      }),
      listStructureSaves: async () => [],
      readStructureSave: async () => new Uint8Array(),
    };
    const { plan } = planFor('mc-26.3', 'map');
    const h = host(plan, started);
    const onDone = vi.fn();
    render(
      <ExportMapDialog
        maps={maps}
        target={target}
        namespace="ruby_mod"
        projectName="Sky Race"
        build={async () => modContent}
        onDone={onDone}
        onClose={vi.fn()}
        openMapHost={h.value}
      />,
    );
    const user = userEvent.setup();
    await waitFor(() =>
      expect(screen.getByTestId('export-map-dialog-submit')).not.toHaveProperty('disabled', true),
    );
    await user.click(screen.getByTestId('export-map-dialog-submit'));
    await user.click(await screen.findByTestId('world-picker-submit'));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const line = h.notes.find((note) => 'action' in note) as
      | { text: string; action: { label: string; run(): void } }
      | undefined;
    expect(line?.text).toBe(onDone.mock.calls[0]?.[0]);
    expect(line?.action.label).toBe(OPEN_MAP_WORDS.button);
    line?.action.run();
    await waitFor(() => expect(h.openMap).toHaveBeenCalledTimes(1));
    expect(h.openMap.mock.calls[0]?.[0]).toMatchObject({
      mapName: 'Sky Race',
      jars: [{ modId: 'ruby_mod' }],
    });
  });

  it('keeps the words of Open in my launcher plain', () => {
    const root = document.createElement('div');
    root.textContent = Object.values(OPEN_MAP_WORDS).join(' ');
    expectPlain(root);
  });
});
