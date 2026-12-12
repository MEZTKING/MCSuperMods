// @vitest-environment happy-dom
/**
 * The Modpack Studio's **Bring in a modpack…** (ADR 0151 R3; B1343): the review **What this
 * modpack is made of** over a made-up `.mrpack`, **Download them**, **Bring it in**, then the
 * new modpack's **Kept as they are** with **Bring this in** on a pack inside. MSM's own made-up
 * packs only; no network.
 */
import type { Modpack } from '@msm/core';
import type { MrpackIndex, MrpackIndexFile } from '@msm/interop';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type BringInStart,
  onOpenBringIn,
} from '../../../src/renderer/src/components/bring-in/open';
import { ModpackStudio } from '../../../src/renderer/src/modpacks/ModpackStudio';
import { openModpackBringIn } from '../../../src/renderer/src/modpacks/open-bring-in';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type { BringInOpenAnswer } from '../../../src/shared/bring-in';
import type {
  ModpackBringInRequest,
  ModpackFindModsAnswer,
} from '../../../src/shared/modpack-bring-in';
import type { ModpackView, PlatformAdapter } from '../../../src/shared/platform';

afterEach(cleanup);

const firstTarget = builtInTargets[0]?.target;
if (firstTarget === undefined) throw new Error('no target');
const target = firstTarget;
const targets = builtInTargets.map((bundle) => bundle.target);
const LOADER = '0.0.1-msm';

/** A made-up Modrinth jar, its hashes made up too (nothing is downloaded or read). */
const STONE: MrpackIndexFile = {
  path: 'mods/msm-soft-stone.jar',
  sha1: 'a'.repeat(40),
  sha512: 'a'.repeat(128),
  env: { client: 'required', server: 'optional' },
  downloads: ['https://cdn.modrinth.com/data/MsmMade1/versions/MsmVers1/msm-soft-stone.jar'],
  hosts: ['cdn.modrinth.com'],
  fileSize: 42,
};
/** A made-up resource pack from GitHub, for players' games only. */
const HUB: MrpackIndexFile = {
  path: 'resourcepacks/msm-hub.zip',
  sha1: 'b'.repeat(40),
  sha512: 'b'.repeat(128),
  env: { client: 'required', server: 'unsupported' },
  downloads: ['https://github.com/msm-made-up/hub/releases/download/v1/msm-hub.zip'],
  hosts: ['github.com'],
  fileSize: 20,
};

/** A made-up modpack's index as `bringIn:open` hands it: two files, overrides on each side. */
function madeUpIndex(): MrpackIndex {
  return {
    formatVersion: 1,
    name: 'MSM made-up modpack',
    versionId: '1.0.0',
    minecraft: target.mcVersion,
    loaders: [{ id: 'fabric-loader', version: LOADER }],
    otherDependencies: [],
    files: [STONE, HUB],
    skipped: [],
    overrides: [
      {
        path: 'config/msm-made-up.json',
        side: 'both',
        entry: 'overrides/config/msm-made-up.json',
        size: 2,
        nested: false,
        tooLarge: false,
      },
      {
        path: 'resourcepacks/msm-made-up-looks.zip',
        side: 'client',
        entry: 'client-overrides/resourcepacks/msm-made-up-looks.zip',
        size: 30,
        nested: true,
        tooLarge: false,
      },
      {
        path: 'server.properties',
        side: 'server',
        entry: 'server-overrides/server.properties',
        size: 3,
        nested: false,
        tooLarge: false,
      },
    ],
    found: [
      {
        path: 'resourcepacks/msm-made-up-looks.zip',
        side: 'client',
        kind: 'resourcepack',
        archive: true,
        files: ['resourcepacks/msm-made-up-looks.zip'],
      },
    ],
    outside: [],
  };
}

function fakeServices(index: MrpackIndex) {
  let stored: Modpack | null = null;
  const view = (): ModpackView => ({
    root: '/packs/brought',
    modpack: stored as Modpack,
    members: [],
  });
  const opened = {
    handle: 'h1',
    name: 'msm-made-up.mrpack',
    source: 'archive',
    fileBytes: 1,
    sha512: null,
    sha1: null,
    identity: { kind: 'modpack' },
    rootPrefix: '',
    packMeta: null,
    mod: null,
    entries: [],
    junk: [],
    outside: [],
    totalBytes: 0,
    originalKeepable: false,
    modpack: index,
  };
  const bringIn = {
    open: vi.fn(async () => ({ ok: true, opened }) as unknown as BringInOpenAnswer),
    close: vi.fn(async () => undefined),
  };
  const modpacks: NonNullable<PlatformAdapter['modpacks']> = {
    list: async () =>
      stored === null ? [] : [{ root: '/packs/brought', name: stored.name, found: true }],
    create: vi.fn(),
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
    addProject: vi.fn(async () => null),
    readProject: async () => [],
    lookupMod: vi.fn(),
    findMods: vi.fn(
      async (): Promise<ModpackFindModsAnswer> => ({
        ok: true,
        found: [
          {
            sha512: STONE.sha512,
            projectId: 'MsmMade1',
            versionId: 'MsmVers1',
            title: 'MSM Soft Stone',
            versionNumber: '1.0.0',
            licence: { id: 'MIT', name: '', url: null },
          },
        ],
      }),
    ),
    downloadFiles: vi.fn(async (files: { sha512: string }[]) =>
      files.map((file) => ({ sha512: file.sha512, ok: true as const })),
    ),
    bringIn: vi.fn(async (request: ModpackBringInRequest) => {
      stored = {
        formatVersion: 1,
        name: request.name,
        version: request.version,
        targetId: request.targetId,
        projects: [],
        mods: request.mods,
        kept: request.kept.map(({ path, side }) => ({
          path,
          side,
          sha512: '0'.repeat(128),
          size: 1,
        })),
      };
      return { ok: true as const, view: view(), files: request.kept.length, bytes: 1 };
    }),
    readKept: vi.fn(async () => []),
  };
  return { bringIn, modpacks };
}

describe('Bring in a modpack… in the Modpack Studio', () => {
  it('reviews a modpack, downloads the other files, brings it in and offers its packs', async () => {
    const { bringIn, modpacks } = fakeServices(madeUpIndex());
    const asked: (BringInStart | undefined)[] = [];
    const stop = onOpenBringIn((start) => asked.push(start));
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{} as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={targets}
        currentProjectRoot="/projects/ruby"
        defaultTargetId={target.id}
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
        bringIn={bringIn}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('modpack-bring-in'));
    expect(bringIn.open).toHaveBeenCalledWith({
      source: { type: 'pick', what: 'file' },
      accept: 'modpack',
    });
    const review = await screen.findByTestId('modpack-bring-in-review');
    expect(within(review).getByText('What this modpack is made of')).toBeTruthy();
    expect(screen.getByTestId('modpack-bring-in-made-for').textContent).toBe(
      `Made for Minecraft ${target.mcVersion} with Fabric Loader ${LOADER}.`,
    );
    // One batched call by SHA-512 for the files on Modrinth's host.
    expect(modpacks.findMods).toHaveBeenCalledOnce();
    expect(modpacks.findMods).toHaveBeenCalledWith([STONE.sha512]);
    await waitFor(() =>
      expect(screen.getByTestId('modpack-bring-in-mods').textContent).toContain('MSM Soft Stone'),
    );
    expect(
      screen.getAllByTestId('modpack-bring-in-download').map((row) => row.textContent),
    ).toEqual([expect.stringContaining('msm-hub.zip')]);
    await user.click(screen.getByTestId('modpack-bring-in-download-them'));
    expect(modpacks.downloadFiles).toHaveBeenCalledWith([
      {
        name: 'msm-hub.zip',
        urls: HUB.downloads,
        sha512: HUB.sha512,
        size: HUB.fileSize,
      },
    ]);
    await waitFor(() =>
      expect(screen.getByTestId('modpack-bring-in-downloads').textContent).toContain(
        'Downloaded and checked.',
      ),
    );
    await user.click(screen.getByTestId('modpack-bring-in-go'));
    if (modpacks.bringIn === undefined) throw new Error('no bringIn');
    const request = vi.mocked(modpacks.bringIn).mock.calls[0]?.[0];
    expect(request?.handle).toBe('h1');
    expect(request?.targetId).toBe(target.id);
    expect(request?.mods.map((mod) => mod.title)).toEqual(['MSM Soft Stone']);
    expect(request?.kept).toContainEqual({
      path: 'resourcepacks/msm-hub.zip',
      side: 'client',
      from: { type: 'download', sha512: HUB.sha512 },
    });
    const keptCount = request?.kept.length ?? 0;
    await waitFor(() =>
      expect(screen.getByTestId('modpack-message').textContent).toBe(
        `Brought in ${request?.name}: 1 mod from Modrinth and ${keptCount} files kept as they are.`,
      ),
    );
    // The review closed its opened file.
    await waitFor(() => expect(bringIn.close).toHaveBeenCalledWith({ handle: 'h1' }));
    // The kept files, with Bring this in on a pack inside.
    expect(screen.getByTestId('modpack-kept-count').textContent).toContain(
      'files kept as they are',
    );
    const packs = screen.getAllByTestId('modpack-kept-pack');
    expect(packs.length).toBeGreaterThan(0);
    await user.click(within(packs[0] as HTMLElement).getByTestId('modpack-kept-bring-in'));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ type: 'path' });
    expect((asked[0] as { path: string }).path.startsWith('/packs/brought/kept/')).toBe(true);
    stop();
  });

  it('opens the review when the window asks for it', async () => {
    const { bringIn, modpacks } = fakeServices(madeUpIndex());
    openModpackBringIn({ type: 'path', path: '/downloads/msm-made-up.mrpack' });
    render(
      <ModpackStudio
        session={{} as ProjectSession}
        modpacks={modpacks}
        testInMinecraft={{} as PlatformAdapter['testInMinecraft']}
        saveFile={async () => null}
        targets={targets}
        currentProjectRoot={null}
        defaultTargetId={target.id}
        onOpenProject={vi.fn()}
        onClose={vi.fn()}
        bringIn={bringIn}
      />,
    );
    expect(await screen.findByTestId('modpack-bring-in-review')).toBeTruthy();
    expect(bringIn.open).toHaveBeenCalledWith({
      source: { type: 'path', path: '/downloads/msm-made-up.mrpack' },
      accept: 'modpack',
    });
    const user = userEvent.setup();
    await user.click(screen.getByTestId('modpack-bring-in-cancel'));
    await waitFor(() => expect(screen.queryByTestId('modpack-bring-in-review')).toBeNull());
    expect(bringIn.close).toHaveBeenCalledWith({ handle: 'h1' });
    expect(modpacks.bringIn).not.toHaveBeenCalled();
  });
});
