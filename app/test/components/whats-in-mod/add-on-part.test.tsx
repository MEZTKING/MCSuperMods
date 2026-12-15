// @vitest-environment happy-dom
/**
 * **Changes to <mod>** on an add-on's page (ADR 0151 D11 and F31; FX7): an add-on whose base is
 * a Modrinth pin shows a line and a button and no listing until the press, then the mod's files
 * from the pinned file fetched through a stand-in `onlinePacks.download` and opened as a download;
 * a wrong file or a failed download is said in words with no listing; nothing reaches the network.
 * An add-on with its copy in `original/` lists at once, as before. The mod is MSM's own made-up
 * one; nobody's real mod.
 */
import { createMemoryFileSystem, type Project } from '@msm/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addOnProject } from '../../../src/renderer/src/bring-in/add-on';
import type { SourceRecord } from '../../../src/renderer/src/bring-in/source-record';
import type { WhatsInModHost } from '../../../src/renderer/src/whats-in-mod/parts';
import {
  listFromModrinthWords,
  part,
} from '../../../src/renderer/src/whats-in-mod/parts/add-on.part';
import type {
  BringInOpened,
  BringInPlatform,
  BringInSource,
  OnlinePacksDownloadRequest,
  OnlinePacksPlatform,
} from '../../../src/shared/bring-in';
import { newSession } from '../../session-fixture';

const SHA = 'c'.repeat(128);
const PINNED_SHA = 'e'.repeat(128);
const WORDS = listFromModrinthWords('Lumen');

const MODRINTH = {
  projectId: 'msm-made-up-project',
  versionId: 'msm-made-up-version',
  title: 'Lumen',
  fileName: 'lumen-1.1.jar',
  url: 'https://cdn.modrinth.com/data/msm-made-up-project/versions/msm-made-up-version/lumen-1.1.jar',
  sha1: 'd'.repeat(40),
  sha512: PINNED_SHA,
  size: 3,
};

function modRecord(): SourceRecord {
  return {
    name: 'Lumen',
    authors: ['MSM test'],
    licence: { id: 'MIT' },
    sha512: SHA,
    fileName: 'lumen-1.0.jar',
    kind: 'fabric-mod',
    broughtIn: '2026-12-15T00:00:00.000Z',
    version: '1.0',
  };
}

/** The made-up mod as main's pack reader opens it: one picture in its namespace. */
function openedWith(sha512: string): BringInOpened {
  return {
    handle: 'pack-made-up-lumen',
    name: 'lumen.jar',
    source: 'archive',
    fileBytes: 9,
    sha512,
    sha1: 'd'.repeat(40),
    identity: { kind: 'fabric-mod' },
    rootPrefix: '',
    packMeta: null,
    mod: null,
    junk: [],
    outside: [],
    totalBytes: 9,
    originalKeepable: true,
    entries: [
      {
        path: 'assets/lumen/textures/block/lamp.png',
        size: 9,
        kind: 'picture',
        nested: false,
        tooLarge: false,
      },
    ],
  } as unknown as BringInOpened;
}

interface Doubles {
  readonly opens: BringInSource[];
  readonly downloads: OnlinePacksDownloadRequest[];
}

/** Stand-ins for main's pack reader and Modrinth; `answer` is what the download says. */
function stubBridges(options: {
  readonly downloaded?: string;
  readonly downloadFails?: string;
  readonly openedSha?: string;
}): Doubles {
  const doubles: Doubles = { opens: [], downloads: [] };
  const bringIn: Pick<BringInPlatform, 'open' | 'close' | 'read'> = {
    open: async (request) => {
      doubles.opens.push(request.source);
      const sha =
        options.openedSha ?? (request.source.type === 'download' ? request.source.sha512 : SHA);
      return { ok: true, opened: openedWith(sha) };
    },
    close: async () => undefined,
    read: async () => [],
  };
  const onlinePacks: Pick<OnlinePacksPlatform, 'download'> = {
    download: async (request) => {
      doubles.downloads.push(request);
      if (options.downloadFails !== undefined) {
        return {
          ok: false,
          code: 'network',
          message: options.downloadFails,
          retryAfterSeconds: null,
        } as never;
      }
      return {
        ok: true,
        download: { sha512: options.downloaded ?? PINNED_SHA, fileName: 'lumen-1.1.jar' },
      } as never;
    },
  };
  vi.stubGlobal('msm', { bringIn, onlinePacks });
  return doubles;
}

async function renderPart(base: SourceRecord['base']) {
  const { session } = newSession(createMemoryFileSystem());
  await session.newProject();
  const made = await addOnProject({
    mod: modRecord(),
    base: base ?? { original: 'original/lumen-1.0.jar' },
    namespaces: ['lumen'],
    folderName: 'Lumen changes',
    targetId: session.target.id,
    plugins: [],
    registry: session.registry,
    now: () => '2026-12-15T12:00:00.000Z',
  });
  const host = {
    session,
    project: made.project as Project,
    root: '/made-up/Lumen changes',
    target: session.target,
    open: vi.fn(),
    readAsset: async () => new Uint8Array(),
    minecraftChanges: undefined,
    vanillaAssets: null,
    onSetUp: vi.fn(),
  } as unknown as WhatsInModHost;
  const Part = part[0]?.Part;
  if (Part === undefined) throw new Error('No add-on part');
  render(<Part model={{} as never} host={host} />);
}

const fetchSpy = vi.fn(async () => {
  throw new Error('No network in this test');
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchSpy.mockClear();
});

describe('an add-on over a Modrinth-pinned base (FX7)', () => {
  it('shows the button and no listing before the press, and fetches nothing', async () => {
    const doubles = stubBridges({});
    await renderPart({ modrinth: MODRINTH });
    expect((await screen.findByTestId('add-on-pinned')).textContent).toContain(WORDS.line);
    expect(screen.getByTestId('add-on-list-pinned').textContent).toBe(
      "List Lumen's files from Modrinth",
    );
    expect(screen.queryByTestId('add-on-files')).toBeNull();
    expect(doubles.downloads).toEqual([]);
    expect(doubles.opens).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('lists the mod’s files after the press, from the checked download', async () => {
    const doubles = stubBridges({});
    await renderPart({ modrinth: MODRINTH });
    await userEvent.click(await screen.findByTestId('add-on-list-pinned'));
    const files = await screen.findByTestId('add-on-files');
    expect(files.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(doubles.downloads.map((each) => each.file)).toEqual([
      {
        fileName: MODRINTH.fileName,
        url: MODRINTH.url,
        size: MODRINTH.size,
        sha512: PINNED_SHA,
      },
    ]);
    expect(doubles.opens).toEqual([
      { type: 'download', sha512: PINNED_SHA, fileName: 'lumen-1.1.jar' },
    ]);
    expect(screen.queryByTestId('add-on-pinned')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a download that is not the pinned file, with no listing', async () => {
    stubBridges({ downloaded: 'f'.repeat(128) });
    await renderPart({ modrinth: MODRINTH });
    await userEvent.click(await screen.findByTestId('add-on-list-pinned'));
    expect((await screen.findByTestId('add-on-pinned-said')).textContent).toBe(WORDS.notTheSame);
    expect(screen.queryByTestId('add-on-files')).toBeNull();
  });

  it('refuses an opened file whose SHA-512 is not the pin’s, with no listing', async () => {
    stubBridges({ openedSha: 'f'.repeat(128) });
    await renderPart({ modrinth: MODRINTH });
    await userEvent.click(await screen.findByTestId('add-on-list-pinned'));
    expect((await screen.findByTestId('add-on-pinned-said')).textContent).toBe(WORDS.notTheSame);
    expect(screen.queryByTestId('add-on-files')).toBeNull();
  });

  it('says a failed download in words, with no listing', async () => {
    stubBridges({ downloadFails: 'Modrinth could not be reached.' });
    await renderPart({ modrinth: MODRINTH });
    await userEvent.click(await screen.findByTestId('add-on-list-pinned'));
    expect((await screen.findByTestId('add-on-pinned-said')).textContent).toBe(
      'Lumen could not be downloaded from Modrinth, so its files are not listed. Modrinth could not be reached.',
    );
    expect(screen.queryByTestId('add-on-files')).toBeNull();
  });
});

describe('an add-on with its copy in original/', () => {
  it('lists the mod’s files at once from its copy, with no button and no download', async () => {
    const doubles = stubBridges({});
    await renderPart({ original: 'original/lumen-1.0.jar' });
    const files = await screen.findByTestId('add-on-files');
    expect(files.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('add-on-pinned')).toBeNull();
    expect(doubles.opens).toEqual([
      { type: 'path', path: '/made-up/Lumen changes/original/lumen-1.0.jar' },
    ]);
    expect(doubles.downloads).toEqual([]);
  });
});
