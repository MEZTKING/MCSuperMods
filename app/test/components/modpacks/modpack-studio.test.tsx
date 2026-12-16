// @vitest-environment happy-dom
import type { Modpack } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModpackStudio } from '../../../src/renderer/src/modpacks/ModpackStudio';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type { ModpackView, PlatformAdapter } from '../../../src/shared/platform';

afterEach(cleanup);

const sodium = {
  projectId: 'AANobbMI',
  versionId: 'VERSION1',
  title: 'Sodium',
  fileName: 'sodium.jar',
  url: 'https://cdn.modrinth.com/data/AANobbMI/versions/VERSION1/sodium.jar',
  sha1: 'a'.repeat(40),
  sha512: 'b'.repeat(128),
  size: 42,
};

function fakeModpacks() {
  let stored: Modpack | null = null;
  const view = (): ModpackView => ({
    root: '/packs/ruby',
    modpack: stored as Modpack,
    members: (stored?.projects ?? []).map(({ path }) => ({
      path,
      root: `/projects/${path}`,
      found: true,
      name: 'Ruby mod',
      targetId: 'mc-26.3',
    })),
  });
  const api: NonNullable<PlatformAdapter['modpacks']> = {
    list: async () =>
      stored === null ? [] : [{ root: '/packs/ruby', name: stored.name, found: true }],
    create: vi.fn(async (name: string, targetId: string) => {
      stored = { formatVersion: 1, name, version: '1.0.0', targetId, projects: [], mods: [] };
      return view();
    }),
    addExisting: async () => null,
    forget: async () => {
      stored = null;
    },
    read: async () => view(),
    checkMods: vi.fn(async () => []),
    write: async (_root, modpack) => {
      stored = modpack;
      return view();
    },
    addProject: vi.fn(async (_root, projectRoot) => {
      if (stored === null || projectRoot === null) return null;
      stored = { ...stored, projects: [...stored.projects, { path: '../ruby' }] };
      return view();
    }),
    readProject: async () => [],
    lookupMod: vi.fn(async (input: string) => {
      if (input === 'nope') throw new Error('Modrinth has no such project.');
      return { file: sodium, versionNumber: '0.6.2', requiredProjects: ['P7dR8mSH', 'OTHER123'] };
    }),
  };
  return api;
}

function renderDialog(api = fakeModpacks()) {
  render(
    <ModpackStudio
      session={{} as ProjectSession}
      modpacks={api}
      testInMinecraft={{} as PlatformAdapter['testInMinecraft']}
      saveFile={async () => null}
      targets={builtInTargets.map((entry) => entry.target)}
      currentProjectRoot="/projects/ruby"
      defaultTargetId="mc-26.3"
      onOpenProject={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return api;
}

describe('ModpackStudio', () => {
  it('creates a modpack, adds the open project and a Modrinth mod', async () => {
    const api = renderDialog();
    const user = userEvent.setup();
    expect(await screen.findByText('No modpacks yet.')).toBeTruthy();
    await user.click(screen.getByTestId('modpack-new'));
    expect(api.create).toHaveBeenCalledWith('My modpack', 'mc-26.3');
    const details = await screen.findByTestId('modpack-details');
    expect((within(details).getByTestId('modpack-name') as HTMLInputElement).value).toBe(
      'My modpack',
    );
    await user.click(screen.getByTestId('modpack-add-open-project'));
    expect(api.addProject).toHaveBeenCalledWith('/packs/ruby', '/projects/ruby');
    expect(await within(screen.getByTestId('modpack-members')).findByText('Ruby mod')).toBeTruthy();
    await user.type(screen.getByTestId('modpack-mod-input'), 'sodium');
    await user.click(screen.getByTestId('modpack-add-mod'));
    await waitFor(() =>
      expect(screen.getByTestId('modpack-message').textContent).toBe(
        'Added Sodium 0.6.2. It also needs these Modrinth projects: OTHER123. Add them too.',
      ),
    );
    expect(within(screen.getByTestId('modpack-mods')).getByText('Sodium')).toBeTruthy();
    expect(screen.getAllByTestId('modpack-entry').map((entry) => entry.textContent)).toEqual([
      'My modpack',
    ]);
  });

  it('updates pinned mods for the Minecraft version and names the ones without a version', async () => {
    const api = renderDialog();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-new'));
    await user.type(await screen.findByTestId('modpack-mod-input'), 'sodium');
    await user.click(screen.getByTestId('modpack-add-mod'));
    await within(screen.getByTestId('modpack-mods')).findByText('Sodium');
    const lookups = vi.mocked(api.lookupMod).mock.calls.length;
    const { title: _title, ...file } = sodium;
    vi.mocked(api.checkMods).mockImplementation(async (sha1s) =>
      sha1s.map((from) => ({
        from,
        file: { ...file, versionId: 'VERSION2', sha1: 'c'.repeat(40) },
        versionNumber: '0.7.0',
      })),
    );
    await user.click(screen.getByTestId('modpack-update-mods'));
    await waitFor(() =>
      expect(screen.getByTestId('modpack-message').textContent).toBe('1 mod(s) updated.'),
    );
    // One batched call for the pack by the pinned files' hashes, none a mod (ADR 0136 F14).
    expect(api.checkMods).toHaveBeenCalledOnce();
    expect(api.checkMods).toHaveBeenLastCalledWith([sodium.sha1], expect.any(String));
    expect(vi.mocked(api.lookupMod).mock.calls).toHaveLength(lookups);
    expect(within(screen.getByTestId('modpack-mods')).getByText('Sodium')).toBeTruthy();
    // No build for the version: the mod is kept and named.
    vi.mocked(api.checkMods).mockResolvedValue([]);
    await user.click(screen.getByTestId('modpack-update-mods'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Sodium'));
    expect(api.checkMods).toHaveBeenCalledTimes(2);
    expect(api.checkMods).toHaveBeenLastCalledWith(['c'.repeat(40)], expect.any(String));
    expect(within(screen.getByTestId('modpack-mods')).getByText('Sodium')).toBeTruthy();
  });

  it('shows lookup errors', async () => {
    renderDialog();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-new'));
    await user.type(await screen.findByTestId('modpack-mod-input'), 'nope');
    await user.click(screen.getByTestId('modpack-add-mod'));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('Modrinth has no such project.'),
    );
  });

  it('makes the modpack a NeoForge one and asks Modrinth with NeoForge (ADR 0159 D6)', async () => {
    const api = renderDialog();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-new'));
    await user.type(await screen.findByTestId('modpack-mod-input'), 'sodium');
    await user.click(screen.getByTestId('modpack-add-mod'));
    await within(screen.getByTestId('modpack-mods')).findByText('Sodium');
    const loader = screen.getByTestId('modpack-loader') as HTMLSelectElement;
    expect(loader.value).toBe('fabric');
    await user.selectOptions(loader, 'neoforge');
    await waitFor(() =>
      expect(screen.getByTestId('modpack-message').textContent).toBe(
        "The modpack is now a NeoForge one: choose Update mods to get each Modrinth mod's NeoForge version.",
      ),
    );
    expect((screen.getByTestId('modpack-loader') as HTMLSelectElement).value).toBe('neoforge');
    vi.mocked(api.checkMods).mockResolvedValue([]);
    await user.click(screen.getByTestId('modpack-update-mods'));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'No NeoForge version for this Minecraft version was found for: Sodium.',
      ),
    );
    expect(api.checkMods).toHaveBeenLastCalledWith([sodium.sha1], expect.any(String), 'neoforge');
    await user.clear(screen.getByTestId('modpack-mod-input'));
    await user.type(screen.getByTestId('modpack-mod-input'), 'iris');
    await user.click(screen.getByTestId('modpack-add-mod'));
    await waitFor(() =>
      expect(api.lookupMod).toHaveBeenLastCalledWith('iris', expect.any(String), 'neoforge'),
    );
  });
});
