// @vitest-environment happy-dom
/**
 * The Modpack Studio's instance part and live parts (B750, B751): Its own instance finds only the
 * modpack's own `pack` instance (never the shared MCSuperMods Test instance, the Plain one, a map's
 * or another modpack's), shows it in its folder and removes it after a question; Test modpack
 * goes through the offer card and then looks again; the member cards and What players get follow
 * the modpack as members come and go.
 */
import type { Modpack } from '@msm/core';
import { builtInTargets, targetById } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModpackInstance } from '../../../src/renderer/src/modpacks/ModpackInstance';
import { ModpackStudio } from '../../../src/renderer/src/modpacks/ModpackStudio';
import { FABRIC_API_NAME } from '../../../src/renderer/src/modpacks/players-get';
import { modpackInstanceOf } from '../../../src/renderer/src/modpacks/test-modpack';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type {
  InstanceDoneResult,
  ManagedThing,
  ModpackMemberSummary,
  ModpackTestResult,
  ModpackView,
  PlatformAdapter,
} from '../../../src/shared/platform';
import { planFor } from '../instances/plans';
import { expectPlain } from '../plain-sweep';

vi.mock('../../../src/renderer/src/modpacks/build', () => ({
  buildModpackJars: vi.fn(async () => ({
    ok: true,
    problems: [],
    jars: [{ modId: 'ruby_mod', data: new Uint8Array([1]), fileName: 'ruby_mod.jar' }],
  })),
  modpackMrpack: vi.fn(),
}));

afterEach(cleanup);
// What people see: every More options closed (the setup opens them for the field tests).
beforeEach(() => {
  window.msmMoreOptionsOpen = false;
});

const target = targetById('mc-26.3')?.target;
if (target === undefined) throw new Error('mc-26.3 is missing');
const MC = target.mcVersion;

function thing(kind: ManagedThing['kind'], name: string, owner: string | null): ManagedThing {
  return {
    id: `instance:/prism/instances/${name}`,
    kind,
    name,
    owner,
    mcVersion: MC,
    loader: { kind: kind === 'plain' ? 'none' : 'fabric', version: null },
    launcher: 'prism',
    path: `/prism/instances/${name}`,
    eulaAccepted: null,
    running: false,
  };
}

const TEST = thing('test', `MCSuperMods Test (${MC})`, null);
const PLAIN = thing('plain', `MCSuperMods Plain (${MC})`, null);
const OTHER_PACK = thing('pack', `MCSuperMods Pack Other (${MC})`, 'Other');
const MAP = thing('map', `MCSuperMods Map Cosy Pack (${MC})`, 'Cosy Pack');
const COSY = thing('pack', `MCSuperMods Pack Cosy Pack (${MC})`, 'Cosy Pack');

function fakeInstances(things: ManagedThing[]) {
  const list = [...things];
  return {
    list: vi.fn(async () => [...list]),
    remove: vi.fn(async (id: string): Promise<InstanceDoneResult> => {
      const index = list.findIndex((entry) => entry.id === id);
      if (index >= 0) list.splice(index, 1);
      return { ok: true };
    }),
    showInFolder: vi.fn(async (): Promise<InstanceDoneResult> => ({ ok: true })),
    things: list,
  };
}

describe('Its own instance (B751)', () => {
  it('finds only the modpack’s own instance for its Minecraft version', () => {
    const all = [TEST, PLAIN, OTHER_PACK, MAP, COSY];
    expect(modpackInstanceOf(all, 'Cosy Pack', MC)).toBe(COSY);
    expect(modpackInstanceOf(all, 'Cosy Pack', '0.0')).toBeNull();
    expect(modpackInstanceOf([TEST, PLAIN, MAP, OTHER_PACK], 'Cosy Pack', MC)).toBeNull();
    // A modpack named like nothing MSM made never picks the test instance.
    expect(modpackInstanceOf([TEST], '', MC)).toBeNull();
  });

  it('says it is not made yet when only the test and other instances exist', async () => {
    const instances = fakeInstances([TEST, PLAIN, OTHER_PACK, MAP]);
    render(
      <ModpackInstance instances={instances} modpackName="Cosy Pack" mcVersion={MC} revision={0} />,
    );
    const state = screen.getByTestId('modpack-instance-state');
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('not-made'));
    expect(screen.queryByTestId('modpack-instance-remove')).toBeNull();
    expect(screen.queryByTestId('modpack-instance-show')).toBeNull();
    expectPlain(screen.getByTestId('modpack-instance'));
  });

  it('shows it, shows it in its folder and removes it after a question', async () => {
    const instances = fakeInstances([TEST, PLAIN, COSY]);
    const user = userEvent.setup();
    render(
      <ModpackInstance instances={instances} modpackName="Cosy Pack" mcVersion={MC} revision={0} />,
    );
    const state = screen.getByTestId('modpack-instance-state');
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('made'));
    expect(state.textContent).toContain(COSY.name);
    // The folder only under More options.
    expect(screen.queryByTestId('modpack-instance-folder')).toBeNull();
    expectPlain(screen.getByTestId('modpack-instance'));

    await user.click(screen.getByTestId('modpack-instance-show'));
    expect(instances.showInFolder).toHaveBeenCalledWith(COSY.id);

    await user.click(screen.getByTestId('modpack-instance-remove'));
    await user.click(screen.getByTestId('modpack-instance-remove-no'));
    expect(instances.remove).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('modpack-instance-remove'));
    await user.click(screen.getByTestId('modpack-instance-remove-yes'));
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('not-made'));
    expect(instances.remove).toHaveBeenCalledTimes(1);
    expect(instances.remove).toHaveBeenCalledWith(COSY.id);
    expect(instances.things.map((entry) => entry.id)).toEqual([TEST.id, PLAIN.id]);
    expect(screen.getByTestId('modpack-instance-notice').textContent).toContain(COSY.name);
  });

  it('says main’s words when Remove fails, and keeps the instance', async () => {
    const instances = fakeInstances([COSY]);
    instances.remove.mockResolvedValueOnce({
      ok: false,
      code: 'not-managed',
      message: 'That folder is not one MCSuperMods made.',
    });
    const user = userEvent.setup();
    render(
      <ModpackInstance instances={instances} modpackName="Cosy Pack" mcVersion={MC} revision={0} />,
    );
    await user.click(await screen.findByTestId('modpack-instance-remove'));
    await user.click(screen.getByTestId('modpack-instance-remove-yes'));
    expect((await screen.findByTestId('modpack-instance-error')).textContent).toBe(
      'That folder is not one MCSuperMods made.',
    );
    expect(screen.getByTestId('modpack-instance-state').getAttribute('data-state')).toBe('made');
  });

  it('cannot look without the instances service', () => {
    render(
      <ModpackInstance instances={null} modpackName="Cosy Pack" mcVersion={MC} revision={0} />,
    );
    expect(screen.getByTestId('modpack-instance-state').getAttribute('data-state')).toBe('unknown');
  });
});

/** A modpack service over one modpack held in memory, with two mods to add. */
function fakeModpacks() {
  let stored: Modpack = {
    formatVersion: 1,
    name: 'Cosy Pack',
    version: '1.0.0',
    targetId: 'mc-26.3',
    projects: [{ path: '../ruby' }],
    mods: [],
  };
  const names: Record<string, string> = { '../ruby': 'Ruby', '../amber': 'Amber' };
  const view = (): ModpackView => ({
    root: '/packs/cosy',
    modpack: stored,
    members: stored.projects.map(({ path }) => ({
      path,
      root: `/p/${path.slice(3)}`,
      found: true,
      name: names[path] ?? null,
      targetId: 'mc-26.3',
    })),
  });
  const cards: Record<string, ModpackMemberSummary> = {
    '../ruby': {
      things: 3,
      picture: null,
      pictureFrom: null,
      target: 'mc-26.3',
      modId: 'ruby_mod',
      modName: 'Ruby Mod',
      modVersion: '2.0.0',
    },
    '../amber': {
      things: 1,
      picture: null,
      pictureFrom: null,
      target: 'mc-26.3',
      modId: null,
      modName: null,
      modVersion: null,
    },
  };
  const api = {
    list: async () => [{ root: '/packs/cosy', name: stored.name, found: true }],
    read: async () => view(),
    write: vi.fn(async (_root: string, modpack: Modpack) => {
      stored = modpack;
      return view();
    }),
    addProject: vi.fn(async () => {
      stored = { ...stored, projects: [...stored.projects, { path: '../amber' }] };
      return view();
    }),
    memberSummary: vi.fn(async (_root: string, path: string) => {
      const card = cards[path];
      if (card === undefined) throw new Error('no');
      return card;
    }),
  } as unknown as NonNullable<PlatformAdapter['modpacks']>;
  return api;
}

function names(testId: string): string[] {
  return screen.getAllByTestId(testId).map((row) => row.textContent ?? '');
}

describe('The Modpack Studio’s live parts (B750, B751)', () => {
  it('member cards and What players get follow added and removed mods', async () => {
    const modpacks = fakeModpacks();
    const user = userEvent.setup();
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{} as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={builtInTargets.map((entry) => entry.target)}
        currentProjectRoot="/p/amber"
        defaultTargetId="mc-26.3"
        initialRoot="/packs/cosy"
        instances={null}
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    // Opened on the modpack asked for, without a click.
    const members = await screen.findByTestId('modpack-members');
    await waitFor(() =>
      expect(within(members).getByTestId('modpack-member-things').textContent).toBe('3 things'),
    );
    expect(within(members).getByTestId('modpack-member-picture-0').dataset.picture).toBe(
      'monogram',
    );
    await waitFor(() => expect(names('modpack-player-mod').join('|')).toContain('Ruby Mod'));
    expect(names('modpack-player-mod')).toEqual([
      expect.stringContaining(FABRIC_API_NAME),
      expect.stringContaining('Ruby Mod2.0.0'),
    ]);

    await user.click(screen.getByTestId('modpack-add-open-project'));
    await waitFor(() => expect(screen.getAllByTestId('modpack-member')).toHaveLength(2));
    await waitFor(() => expect(screen.getAllByTestId('modpack-player-mod')).toHaveLength(3));
    expect(names('modpack-player-mod')[0]).toContain('Amber');
    expect(screen.getByTestId('modpack-players-count').textContent).toBe('3 mods');

    const ruby = screen.getAllByTestId('modpack-member')[0] as HTMLElement;
    await user.click(within(ruby).getByTestId('modpack-member-remove'));
    await waitFor(() => expect(screen.getAllByTestId('modpack-member')).toHaveLength(1));
    expect(names('modpack-player-mod').join('|')).not.toContain('Ruby');
    expect(vi.mocked(modpacks.write).mock.lastCall?.[1].projects).toEqual([{ path: '../amber' }]);
    expectPlain(screen.getByTestId('modpacks-dialog'));
  });

  it('Test modpack: the card, then its own instance; the test instance is never removed', async () => {
    const modpacks = fakeModpacks();
    const things = fakeInstances([TEST, PLAIN]);
    const { plan } = planFor('mc-26.3', 'modpack');
    const runModpack = vi.fn(async (): Promise<ModpackTestResult> => {
      things.things.push(COSY);
      return {
        modsDir: '/x/mods',
        installed: ['ruby_mod.jar'],
        removed: [],
        fabricApi: 'installed',
        fabricApiFile: 'fabric-api.jar',
        launched: true,
        note: null,
        instanceName: COSY.name,
      };
    });
    const offer = vi.fn(async () => ({ kind: 'made' as const, made: {} as never }));
    const user = userEvent.setup();
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{ runModpack } as unknown as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={builtInTargets.map((entry) => entry.target)}
        currentProjectRoot={null}
        defaultTargetId="mc-26.3"
        initialRoot="/packs/cosy"
        instances={{ plan: async () => plan, ...things }}
        offer={offer}
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const state = await screen.findByTestId('modpack-instance-state');
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('not-made'));
    await user.click(screen.getByTestId('modpack-test'));
    await waitFor(() => expect(runModpack).toHaveBeenCalledTimes(1));
    expect(offer).toHaveBeenCalledTimes(1);
    expect(runModpack).toHaveBeenCalledWith(
      'mc-26.3',
      [{ modId: 'ruby_mod', data: new Uint8Array([1]) }],
      [],
      'Cosy Pack',
    );
    expect((await screen.findByTestId('modpack-message')).textContent).toContain(
      `into ${COSY.name}, the modpack's own instance.`,
    );
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('made'));
    expect(state.textContent).toContain(COSY.name);
    await user.click(screen.getByTestId('modpack-instance-remove'));
    await user.click(screen.getByTestId('modpack-instance-remove-yes'));
    await waitFor(() => expect(state.getAttribute('data-state')).toBe('not-made'));
    expect(things.remove.mock.calls).toEqual([[COSY.id]]);
    expect(things.things).toEqual([TEST, PLAIN]);
  });
});
