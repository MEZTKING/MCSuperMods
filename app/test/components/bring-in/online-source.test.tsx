// @vitest-environment happy-dom
/**
 * Find online and From another site (B1245; ADR 0151 D3) over a stand-in `onlinePacks`: nothing
 * sent before Search or Enter, the chips, the version line and Any version, the order, the cards,
 * paging, Bring it in with its checked download, a hash mismatch's sentence, no file for the
 * version, and the two sites opened in the browser.
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ANOTHER_SITE_SENTENCE,
  AnotherSiteSource,
  NO_HASH_SENTENCE,
  type OnlineChosen,
  OnlineSource,
  searchRequestOf,
} from '../../../src/renderer/src/components/bring-in/OnlineSource';
import {
  CHECKED_SENTENCE,
  downloadsWords,
  modrinthPageUrl,
} from '../../../src/renderer/src/components/bring-in/ResultCard';
import {
  type ModpackBringInStart,
  onOpenModpackBringIn,
  takeModpackBringIn,
} from '../../../src/renderer/src/modpacks/open-bring-in';
import { madeUpHit, madeUpVersion, onlineStub, SHA512 } from './online-stub';

afterEach(cleanup);

const NOW = Date.parse('2026-12-11T12:00:00.000Z');

function show(stub = onlineStub(), onChosen = vi.fn<(chosen: OnlineChosen) => void>()) {
  render(<OnlineSource platform={stub} mcVersion="26.3" onChosen={onChosen} now={() => NOW} />);
  return { stub, onChosen };
}

describe('Find online', () => {
  it('sends nothing until Search, though the words, chips, order and Any version change', async () => {
    const { stub } = show();
    const user = userEvent.setup();
    await user.type(screen.getByTestId('bring-in-online-query'), 'castle');
    await user.click(screen.getByTestId('bring-in-online-chip-mod'));
    await user.selectOptions(screen.getByTestId('bring-in-online-sort'), 'downloads');
    await user.click(screen.getByTestId('bring-in-online-any-version'));
    expect(stub.calls()).toBe(0);
    expect(screen.getByTestId('bring-in-online-idle').textContent).toContain('Nothing is sent');
  });

  it('searches on Enter with the words, the chip, the version and the order', async () => {
    const { stub } = show();
    const user = userEvent.setup();
    await user.type(screen.getByTestId('bring-in-online-query'), 'castle{Enter}');
    await screen.findAllByTestId('bring-in-result');
    expect(stub.searches).toEqual([
      {
        query: 'castle',
        type: 'datapack',
        mcVersion: '26.3',
        sort: 'relevance',
        offset: 0,
        limit: 20,
      },
    ]);
  });

  it('shows the version line, and Any version searches without one', async () => {
    const { stub } = show();
    const user = userEvent.setup();
    expect(screen.getByTestId('bring-in-online-version').textContent).toBe('For Minecraft 26.3');
    await user.click(screen.getByTestId('bring-in-online-search'));
    await screen.findAllByTestId('bring-in-result');
    await user.click(screen.getByTestId('bring-in-online-any-version'));
    await waitFor(() => expect(stub.searches).toHaveLength(2));
    expect(stub.searches[1]?.mcVersion).toBeNull();
    expect(screen.getByTestId('bring-in-online-version').textContent).toBe(
      'For any Minecraft version',
    );
  });

  it('asks for Fabric mods on the Mods chip once searched', async () => {
    const { stub } = show();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    await screen.findAllByTestId('bring-in-result');
    await user.click(screen.getByTestId('bring-in-online-chip-mod'));
    await waitFor(() => expect(stub.searches).toHaveLength(2));
    expect(stub.searches[1]).toMatchObject({ type: 'mod', loader: 'fabric' });
    expect(screen.getByTestId('bring-in-online-version').textContent).toBe(
      'For Minecraft 26.3, made for Fabric',
    );
  });

  it('hands a modpack from the Modpacks chip to the Modpack Studio, checked (B1343)', async () => {
    const { stub, onChosen } = show();
    const asked: (ModpackBringInStart | null)[] = [];
    const stop = onOpenModpackBringIn(() => asked.push(takeModpackBringIn()));
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-chip-modpack'));
    expect(screen.getByTestId('bring-in-online-modpack-note').textContent).toBe(
      'A modpack opens in the Modpack Studio, where you see what it is made of before it comes in.',
    );
    await user.click(screen.getByTestId('bring-in-online-search'));
    expect(stub.searches[0]).toMatchObject({ type: 'modpack', loader: 'fabric' });
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(stub.versionCalls).toEqual([{ id: 'msmproj1', loaders: ['fabric'], mcVersion: '26.3' }]);
    expect(asked[0]).toEqual({ type: 'download', sha512: SHA512, fileName: 'made-up-pack.zip' });
    expect(takeModpackBringIn()).toBeNull();
    expect(onChosen).not.toHaveBeenCalled();
    stop();
  });

  it('orders by Most downloaded once searched', async () => {
    const { stub } = show();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    await screen.findAllByTestId('bring-in-result');
    await user.selectOptions(screen.getByTestId('bring-in-online-sort'), 'downloads');
    await waitFor(() => expect(stub.searches).toHaveLength(2));
    expect(stub.searches[1]?.sort).toBe('downloads');
  });

  it('shows each card with its name, author, downloads in words, update, licence and page', async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    const inCard = within(card);
    expect(inCard.getByText('Made-up Pack 1')).toBeTruthy();
    expect(inCard.getByText('by Ann Example')).toBeTruthy();
    expect(card.textContent).toContain('12 thousand downloads · Updated 3 weeks ago');
    expect(inCard.getByTestId('bring-in-result-licence').textContent).toContain(
      'MIT. You may change and share it, keeping its licence notice.',
    );
    expect(inCard.getByTestId('bring-in-result-open').getAttribute('href')).toBe(
      'https://modrinth.com/datapack/made-up-pack-1',
    );
    expect(inCard.getByTestId('bring-in-result-picture').textContent).toBe('MU');
  });

  it('pages one page at a time', async () => {
    const { stub } = show(
      onlineStub({
        total: 45,
        hits: (request) => [madeUpHit((request.offset ?? 0) + 1)],
      }),
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    expect((await screen.findByTestId('bring-in-online-page')).textContent).toBe('Page 1 of 3');
    expect((screen.getByTestId('bring-in-online-previous') as HTMLButtonElement).disabled).toBe(
      true,
    );
    await user.click(screen.getByTestId('bring-in-online-next'));
    await waitFor(() =>
      expect(screen.getByTestId('bring-in-online-page').textContent).toBe('Page 2 of 3'),
    );
    expect(stub.searches.map((request) => request.offset)).toEqual([0, 20]);
  });

  it('says so when nothing is found', async () => {
    show(onlineStub({ hits: () => [] }));
    await userEvent.setup().click(screen.getByTestId('bring-in-online-search'));
    expect((await screen.findByTestId('bring-in-online-none')).textContent).toContain(
      'Nothing found',
    );
  });

  it('shows a failed search in Modrinth’s words', async () => {
    const stub = onlineStub();
    stub.search = async () => ({
      ok: false,
      code: 'rate-limited',
      message: 'Modrinth asked MCSuperMods to wait 30 seconds before searching again.',
      retryAfterSeconds: 30,
    });
    show(stub);
    await userEvent.setup().click(screen.getByTestId('bring-in-online-search'));
    expect((await screen.findByTestId('bring-in-online-failed')).textContent).toBe(
      'Modrinth asked MCSuperMods to wait 30 seconds before searching again.',
    );
  });

  it('brings in the newest file, checked, and hands the dialog the download', async () => {
    const { stub, onChosen } = show();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await waitFor(() => expect(onChosen).toHaveBeenCalledOnce());
    expect(stub.versionCalls).toEqual([
      { id: 'msmproj1', loaders: ['datapack'], mcVersion: '26.3' },
    ]);
    expect(stub.downloads[0]?.file.sha512).toBe(SHA512);
    expect(onChosen.mock.calls[0]?.[0].source).toEqual({
      type: 'download',
      sha512: SHA512,
      fileName: 'made-up-pack.zip',
    });
    expect(within(card).getByTestId('bring-in-result-state').textContent).toBe(CHECKED_SENTENCE);
  });

  it('refuses a file that is not the one Modrinth lists, in one sentence', async () => {
    const { onChosen } = show(onlineStub({ mismatch: true }));
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await waitFor(() =>
      expect(within(card).getByTestId('bring-in-result-state').textContent).toBe(
        'The downloaded file is not the one Modrinth lists, so MCSuperMods did not keep it.',
      ),
    );
    expect(onChosen).not.toHaveBeenCalled();
  });

  it('says when a project has no file for the version', async () => {
    const { stub } = show(onlineStub({ versions: [] }));
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await waitFor(() =>
      expect(within(card).getByTestId('bring-in-result-state').textContent).toBe(
        'This project has no file for Minecraft 26.3. Try Any version under More options.',
      ),
    );
    expect(stub.downloads).toHaveLength(0);
  });

  it('does not download a file Modrinth lists without a check', async () => {
    const version = madeUpVersion('msmproj1');
    const file = version.files[0];
    if (file === undefined) throw new Error('no file');
    const { stub } = show(
      onlineStub({ versions: [{ ...version, files: [{ ...file, sha512: '' }] }] }),
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('no card');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await waitFor(() =>
      expect(within(card).getByTestId('bring-in-result-state').textContent).toBe(NO_HASH_SENTENCE),
    );
    expect(stub.downloads).toHaveLength(0);
  });

  it('sends one search at a time, and only the newest press waiting', async () => {
    const stub = onlineStub();
    const plain = stub.search;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    stub.search = async (request) => {
      const answer = await plain(request);
      if (stub.searches.length === 1) await held;
      return answer;
    };
    show(stub);
    const user = userEvent.setup();
    const box = screen.getByTestId('bring-in-online-query');
    await user.type(box, 'a{Enter}');
    await user.type(box, 'b{Enter}');
    await user.type(box, 'c{Enter}');
    expect(stub.searches.map((request) => request.query)).toEqual(['a']);
    release();
    await waitFor(() =>
      expect(stub.searches.map((request) => request.query)).toEqual(['a', 'abc']),
    );
  });
});

describe('result words', () => {
  it('says downloads in words', () => {
    expect(downloadsWords(1)).toBe('1 download');
    expect(downloadsWords(999)).toBe('999 downloads');
    expect(downloadsWords(12_345)).toBe('12 thousand downloads');
    expect(downloadsWords(1_250_000)).toBe('1.2 million downloads');
    expect(downloadsWords(34_000_000)).toBe('34 million downloads');
  });

  it('names the page by the chip searched', () => {
    expect(modrinthPageUrl({ slug: 'x', types: ['mod', 'datapack'] }, 'datapack')).toBe(
      'https://modrinth.com/datapack/x',
    );
  });

  it('builds the request from the box', () => {
    expect(
      searchRequestOf({
        query: '  tree  ',
        type: 'mod',
        mcVersion: null,
        sort: 'newest',
        offset: 40,
      }),
    ).toEqual({
      query: 'tree',
      type: 'mod',
      mcVersion: null,
      loader: 'fabric',
      sort: 'newest',
      offset: 40,
      limit: 20,
    });
  });
});

describe('From another site', () => {
  it('says to download in the browser and opens the two sites there', () => {
    render(<AnotherSiteSource />);
    expect(screen.getByText(ANOTHER_SITE_SENTENCE)).toBeTruthy();
    const curse = screen.getByRole('link', { name: 'Open CurseForge' });
    const planet = screen.getByRole('link', { name: 'Open Planet Minecraft' });
    expect(curse.getAttribute('href')).toBe('https://www.curseforge.com/minecraft');
    expect(planet.getAttribute('href')).toBe('https://www.planetminecraft.com/');
    expect(curse.getAttribute('target')).toBe('_blank');
  });
});
