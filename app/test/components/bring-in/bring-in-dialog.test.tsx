// @vitest-environment happy-dom
/**
 * Bring in a pack or mod's dialog over a stand-in main (ADR 0151 D1, D2, D6, D7; B1244): the four
 * source cards (B1245's two say "Coming soon" only in a test build), each picker, a picker
 * cancelled, a refusal in main's sentence, a reading cancelled (what was opened is closed), the
 * review of a made-up data pack and of a made-up Fabric jar, **Bring it in** and **Add to my open
 * mod**'s doors, a dropped file, and Escape giving the focus back to the opener; a modpack refused
 * with **Open it in the Modpack Studio** and a Bedrock pack's own review (B1344, ADR 0151 R3, R4).
 */
import type { ResourceLocation } from '@msm/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddClash } from '../../../src/renderer/src/bring-in/add-to-mod';
import { BEDROCK_OWN_WORDS } from '../../../src/renderer/src/bring-in/bedrock/report';
import { bedrockHeading } from '../../../src/renderer/src/components/bring-in/BedrockReview';
import {
  BringInDialog,
  type BringInDialogProps,
  CURSEFORGE_SENTENCE,
  OPEN_IN_MODPACK_STUDIO,
} from '../../../src/renderer/src/components/bring-in/BringInDialog';
import { licenceWords } from '../../../src/renderer/src/components/bring-in/LicenceLine';
import { ANOTHER_SITE_SENTENCE } from '../../../src/renderer/src/components/bring-in/OnlineSource';
import {
  type AddToMyMod,
  reviewOf,
} from '../../../src/renderer/src/components/bring-in/use-bring-in';
import { NOT_FOUND_SENTENCE } from '../../../src/renderer/src/components/bring-in/where-from';
import { modNameError } from '../../../src/renderer/src/components/NewProjectDialog';
import {
  onOpenModpackBringIn,
  takeModpackBringIn,
} from '../../../src/renderer/src/modpacks/open-bring-in';
import type { BringInOpenAnswer } from '../../../src/shared/bring-in';
import { madeUpBedrockAddon, windowAddonFacts } from './bedrock-fixture';
import {
  madeUpContext,
  madeUpDataPack,
  madeUpFabricMod,
  madeUpResourcePack,
  type StubBringIn,
  stubBringIn,
} from './fixture';
import { onlineStub, SHA1, SHA512 } from './online-stub';

afterEach(cleanup);

function renderDialog(platform: StubBringIn, extra: Partial<BringInDialogProps> = {}) {
  const onClose = vi.fn();
  render(
    <BringInDialog
      platform={platform}
      context={madeUpContext()}
      openMod={null}
      defaultParent={async () => '/home/msm/MCSuperMods'}
      nameError={modNameError}
      mcVersion="26.4"
      testBuild
      onClose={onClose}
      {...extra}
    />,
  );
  return { onClose };
}

/** A promise and the function that settles it. */
function later<T>(): { promise: Promise<T>; settle(value: T): void } {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('the source cards (ADR 0151 D1)', () => {
  it('shows the four sources, the other sites in the browser, and nothing coming soon', () => {
    renderDialog(stubBringIn(null), { onlinePacks: onlineStub() });
    const cards = within(screen.getByTestId('bring-in-sources')).getAllByRole('listitem');
    expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
      'bring-in-source-file',
      'bring-in-source-game',
      'bring-in-source-online',
      'bring-in-source-site',
    ]);
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.getByTestId('bring-in-source-site').textContent).toContain(ANOTHER_SITE_SENTENCE);
    const links = within(screen.getByTestId('bring-in-source-site')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('target'))).toEqual(['_blank', '_blank']);
  });

  it('says under the links why CurseForge is not searched, and asks nothing of anyone (ADR 0151 R1)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const online = onlineStub();
    const platform = stubBringIn(null);
    renderDialog(platform, { onlinePacks: online });
    const card = screen.getByTestId('bring-in-source-site');
    const why = within(card).getByTestId('bring-in-curseforge-why');
    expect(why.textContent).toBe(CURSEFORGE_SENTENCE);
    expect(CURSEFORGE_SENTENCE).toContain('CurseForge’s rules for apps');
    const links = within(card).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Open CurseForge',
      'Open Planet Minecraft',
    ]);
    // The sentence comes after the links, and the card has no field for a key.
    const last = links.at(-1);
    if (last === undefined) throw new Error('no links');
    expect(last.compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(within(card).queryByRole('textbox')).toBeNull();
    await new Promise((settle) => setTimeout(settle, 0));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(online.calls()).toBe(0);
    expect(platform.open).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('leaves Find online out where the window has no Modrinth service', () => {
    renderDialog(stubBringIn(null));
    expect(screen.queryByTestId('bring-in-source-online')).toBeNull();
    expect(screen.getByTestId('bring-in-source-game')).toBeTruthy();
  });

  it('lists the game’s packs only once asked, and opens the one chosen', async () => {
    const user = userEvent.setup();
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: 'Not in this test.',
      kind: null,
    }));
    platform.gameSources = vi.fn(async () => ({
      sources: [
        {
          id: 'src-1',
          type: 'resourcepack' as const,
          name: 'Made-up Looks.zip',
          isFolder: false,
          size: 2048,
          gameFolder: { id: 'prism-1', name: 'Made-up Instance' },
          world: null,
        },
      ],
      cut: false,
    }));
    renderDialog(platform);
    expect(platform.gameSources).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('bring-in-show-game'));
    await user.click(await screen.findByTestId('bring-in-game-source'));
    expect(platform.open.mock.calls[0]?.[0].source).toEqual({ type: 'game', id: 'src-1' });
    expect(await screen.findByTestId('bring-in-refused')).toBeTruthy();
    await user.click(screen.getByTestId('bring-in-refused-back'));
    // Back on the game's list, which goes back to every card.
    await user.click(await screen.findByTestId('bring-in-panel-back'));
    expect(screen.getByTestId('bring-in-sources')).toBeTruthy();
  });

  it('opens Find online’s checked download and names its licence in the review', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    const online = onlineStub();
    renderDialog(platform, { onlinePacks: online, mcVersion: '26.3' });
    await user.click(screen.getByTestId('bring-in-show-online'));
    expect(online.calls()).toBe(0);
    await user.click(screen.getByTestId('bring-in-online-search'));
    const [card] = await screen.findAllByTestId('bring-in-result');
    if (card === undefined) throw new Error('No result card.');
    await user.click(within(card).getByTestId('bring-in-result-bring'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(platform.open.mock.calls[0]?.[0].source).toEqual({
      type: 'download',
      sha512: SHA512,
      fileName: 'made-up-pack.zip',
    });
    expect(online.versionCalls[0]?.mcVersion).toBe('26.3');
    expect(screen.getByTestId('bring-in-licence').getAttribute('data-family')).toBe(
      licenceWords('MIT').family,
    );
    expect(screen.getByTestId('bring-in-licence').textContent).toContain('MIT');
    // A download already knows where it came from.
    expect(screen.queryByTestId('bring-in-where-from')).toBeNull();
  }, 30_000);

  it('asks main for a file or a folder, and sends nothing before a press', async () => {
    const user = userEvent.setup();
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: true,
      reason: 'Nothing was chosen.',
      kind: null,
    }));
    renderDialog(platform);
    expect(platform.open).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('bring-in-choose-file'));
    expect(platform.open.mock.calls[0]?.[0].source).toEqual({ type: 'pick', what: 'file' });
    // A picker closed without a choice goes back to the cards, with no refusal.
    await waitFor(() => expect(screen.getByTestId('bring-in-sources')).toBeTruthy());
    expect(screen.queryByTestId('bring-in-refused')).toBeNull();
    await user.click(screen.getByTestId('bring-in-choose-folder'));
    expect(platform.open.mock.calls[1]?.[0].source).toEqual({ type: 'pick', what: 'folder' });
  });

  it('opens a file dropped on the window by its path, and a second drop again', async () => {
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: true,
      reason: 'Nothing was chosen.',
      kind: null,
    }));
    const { rerender } = render(
      <BringInDialog
        platform={platform}
        context={madeUpContext()}
        openMod={null}
        nameError={modNameError}
        mcVersion="26.4"
        start={{ type: 'path', path: '/home/msm/Downloads/made-up.zip' }}
        onClose={() => {}}
      />,
    );
    await waitFor(() => expect(platform.open).toHaveBeenCalledTimes(1));
    expect(platform.open.mock.calls[0]?.[0].source).toEqual({
      type: 'path',
      path: '/home/msm/Downloads/made-up.zip',
    });
    rerender(
      <BringInDialog
        platform={platform}
        context={madeUpContext()}
        openMod={null}
        nameError={modNameError}
        mcVersion="26.4"
        start={{ type: 'path', path: '/home/msm/Downloads/other.jar' }}
        onClose={() => {}}
      />,
    );
    await waitFor(() => expect(platform.open).toHaveBeenCalledTimes(2));
  });
});

describe('reading and refusing (ADR 0151 D2)', () => {
  it('says a refusal in main’s one sentence and goes back to the cards', async () => {
    const user = userEvent.setup();
    const reason = 'This is a Bedrock pack. MSM brings in Java packs and mods only.';
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason,
      kind: 'bedrock-pack',
    }));
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    expect((await screen.findByTestId('bring-in-refused')).textContent).toBe(reason);
    await user.click(screen.getByTestId('bring-in-refused-back'));
    expect(screen.getByTestId('bring-in-sources')).toBeTruthy();
  });

  it('shows the reading’s progress, and Cancel lets it go and closes what was opened', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const opening = later<BringInOpenAnswer>();
    const platform = stubBringIn(made, () => opening.promise);
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    expect(screen.getByTestId('bring-in-reading').textContent).toContain('Opening it');
    const progressId = platform.open.mock.calls[0]?.[0].progressId as string;
    expect(progressId).toBeTruthy();
    platform.progress({
      id: progressId,
      step: 'reading',
      done: 1024 * 1024,
      total: 4 * 1024 * 1024,
    });
    await waitFor(() =>
      expect(screen.getByTestId('bring-in-reading').textContent).toContain(
        'Reading the file: 1 MB of 4 MB',
      ),
    );
    // Another opening's progress is not shown.
    platform.progress({ id: 'someone-else', step: 'reading', done: 3, total: 4 });
    expect(screen.getByTestId('bring-in-reading').textContent).toContain('1 MB of 4 MB');
    await user.click(screen.getByTestId('bring-in-cancel'));
    expect(screen.getByTestId('bring-in-sources')).toBeTruthy();
    // Main answers after the Cancel: the pack is closed at once and no review shows.
    opening.settle({ ok: true, opened: made.opened });
    await waitFor(() =>
      expect(platform.close).toHaveBeenCalledWith({ handle: made.opened.handle }),
    );
    expect(platform.read).not.toHaveBeenCalled();
    expect(screen.queryByTestId('bring-in-review')).toBeNull();
  });

  it('closes the pack when Cancel comes while its files are looked at', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    const reading = later<void>();
    platform.read.mockImplementationOnce(async (request) => {
      await reading.promise;
      return request.files.map((file) => ({
        path: file.path,
        ok: false as const,
        reason: 'not-found' as const,
        message: 'Not there.',
      }));
    });
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await waitFor(() =>
      expect(screen.getByTestId('bring-in-reading').textContent).toContain('Looking at its files'),
    );
    await user.click(screen.getByTestId('bring-in-cancel'));
    expect(platform.close).toHaveBeenCalledWith({ handle: made.opened.handle });
    reading.settle();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('bring-in-review')).toBeNull();
    expect(screen.getByTestId('bring-in-sources')).toBeTruthy();
  });
});

describe('the review (ADR 0151 D4 to D7)', () => {
  it('shows a made-up data pack: its name, what it is, the version line and what it is made of', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    const review = await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    const expected = await reviewOf(made.opened, made.read, madeUpContext());
    expect(screen.getByTestId('bring-in-review-name').textContent).toBe('msm-made-up-data-pack');
    expect(screen.getByTestId('bring-in-what').textContent).toMatch(/^A data pack: \d+ files, /);
    expect(screen.getByTestId('bring-in-version-line').textContent).toBe(
      expected.report.versionLine,
    );
    const madeOf = within(review).getByTestId('bring-in-made-of');
    expect(within(madeOf).getByText('What this pack is made of')).toBeTruthy();
    for (const group of expected.report.groups) {
      expect(screen.getByTestId(`bring-in-made-of-group-${group.id}`).textContent).toContain(
        group.label,
      );
    }
    expect(screen.getByTestId('bring-in-made-of-group-functions')).toBeTruthy();
    // The readme is kept as is and the junk left out, each with its reason; no path shows.
    expect(screen.getByTestId('bring-in-kept').textContent).toContain('Kept as is (1 file)');
    expect(screen.getByTestId('bring-in-left-out').textContent).toContain('Left out (1 file)');
    expect(review.textContent).not.toContain('README.md');
    expect(review.textContent).not.toContain('msm_test:');
    // The files are read in one batch, never past the pack's own handle.
    expect(platform.read).toHaveBeenCalledTimes(1);
    expect(platform.read.mock.calls[0]?.[0].handle).toBe(made.opened.handle);
    // A copy of the original is kept unless unticked.
    expect((screen.getByTestId('bring-in-keep-original') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('bring-in-folder').textContent).toBe(
      'It goes in /home/msm/MCSuperMods.',
    );
  }, 30_000);

  it('shows a made-up Fabric jar: the mod’s own name, version, authors and its code left with the jar', async () => {
    const user = userEvent.setup();
    const made = madeUpFabricMod();
    renderDialog(stubBringIn(made));
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    const expected = await reviewOf(made.opened, made.read, madeUpContext());
    expect(screen.getByTestId('bring-in-review-name').textContent).toBe('MSM Made-up Mod');
    expect(screen.getByTestId('bring-in-what').textContent).toMatch(
      /^A Fabric mod, version 1\.0\.0: \d+ files, /,
    );
    expect(screen.getByText('By MSM Tester and MSM Helper')).toBeTruthy();
    expect(screen.getByText('A mod made up for MCSuperMods tests.')).toBeTruthy();
    expect(screen.getByText('What this mod is made of')).toBeTruthy();
    expect(screen.getByTestId('bring-in-version-line').textContent).toBe(
      expected.report.versionLine,
    );
    // Its code and description stay with the jar: left out, with the census's words.
    const leftOut = screen.getByTestId('bring-in-left-out').textContent ?? '';
    expect(expected.report.leftOut.length).toBeGreaterThan(0);
    for (const reason of expected.report.leftOut) expect(leftOut).toContain(reason.words);
    expect(screen.getByTestId('bring-in-review').textContent).not.toContain('.class');
  }, 30_000);

  it('hands the writer the name, the folder and the original’s copy; says its refusal', async () => {
    const user = userEvent.setup();
    const made = madeUpResourcePack();
    const bringItIn = vi
      .fn<NonNullable<BringInDialogProps['bringItIn']>>()
      .mockResolvedValueOnce('That folder already holds a mod. Choose another name.')
      .mockResolvedValueOnce(null);
    renderDialog(stubBringIn(made), {
      bringItIn,
      pickFolder: async () => '/home/msm/Other',
    });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(screen.getByText('What this pack is made of')).toBeTruthy();
    expect(screen.getByTestId('bring-in-made-of-group-pictures')).toBeTruthy();
    const name = screen.getByTestId('bring-in-name') as HTMLInputElement;
    expect(name.value).toBe('msm-made-up-resource-pack');
    await user.clear(name);
    await user.type(name, 'Mossy Pack');
    await user.click(screen.getByTestId('bring-in-change-folder'));
    await waitFor(() =>
      expect(screen.getByTestId('bring-in-folder').textContent).toBe('It goes in /home/msm/Other.'),
    );
    await user.click(screen.getByTestId('bring-in-keep-original'));
    await user.click(screen.getByTestId('bring-in-bring-it-in'));
    expect(bringItIn).toHaveBeenCalledTimes(1);
    expect(bringItIn.mock.calls[0]?.[1]).toEqual({
      name: 'Mossy Pack',
      parent: '/home/msm/Other',
      folderName: 'Mossy Pack',
      keepOriginal: false,
    });
    expect(bringItIn.mock.calls[0]?.[0].opened.handle).toBe(made.opened.handle);
    expect((await screen.findByTestId('bring-in-write-error')).textContent).toBe(
      'That folder already holds a mod. Choose another name.',
    );
    // A name the folder cannot have is refused before the writer is asked.
    await user.clear(name);
    await user.click(screen.getByTestId('bring-in-bring-it-in'));
    expect(screen.getByTestId('bring-in-write-error').textContent).toBe(
      'Type a name for your mod.',
    );
    expect(bringItIn).toHaveBeenCalledTimes(1);
  }, 30_000);

  it('keeps Bring it in off without a writer, saying so only in a test build', async () => {
    const user = userEvent.setup();
    renderDialog(stubBringIn(madeUpDataPack()), { testBuild: false });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect((screen.getByTestId('bring-in-bring-it-in') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('Coming soon')).toBeNull();
  }, 30_000);

  it('says why no copy of a folder is kept', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const folder = {
      ...made,
      opened: { ...made.opened, source: 'folder' as const, originalKeepable: false },
    };
    renderDialog(stubBringIn(folder));
    await user.click(screen.getByTestId('bring-in-choose-folder'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    const keep = screen.getByTestId('bring-in-keep-original') as HTMLInputElement;
    expect(keep.checked).toBe(false);
    expect(keep.disabled).toBe(true);
    expect(
      screen.getByText('A folder is copied file by file, so there is no single file to keep.'),
    ).toBeTruthy();
  }, 30_000);

  it('offers Add to my open mod under More options, only with a mod open', async () => {
    const user = userEvent.setup();
    const clash: AddClash = {
      key: 'element minecraft:recipe msm_test:twigs',
      path: 'data/msm_test/recipe/twigs.json',
      thing: {
        type: 'element',
        id: 'msm_test:twigs' as ResourceLocation,
        kindId: 'minecraft:recipe',
        mine: { id: 'msm_test:twigs' as ResourceLocation, kind: 'minecraft:recipe' },
      },
      choices: ['mine', 'pack', 'both'],
    };
    const addToMod = {
      clashes: vi.fn(() => [clash]),
      add: vi.fn<AddToMyMod['add']>(async () => null),
    };
    renderDialog(stubBringIn(madeUpDataPack()), { openMod: { name: 'Ruby' }, addToMod });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(screen.queryByTestId('bring-in-add-to-mod')).toBeNull();
    await user.click(screen.getByTestId('more-options-bring-in-review'));
    expect(
      screen.getByText(
        'Add its files to Ruby instead of making a new mod. Undo takes them all back out in one step.',
      ),
    ).toBeTruthy();
    // The clash with the open mod's own recipe: Keep mine by default, Keep both chosen.
    expect(screen.getByTestId('bring-in-clashes').textContent).toContain(
      'One of its things has the same name as one in Ruby. Choose what to keep.',
    );
    const choice = screen.getByTestId('bring-in-clash-0') as HTMLSelectElement;
    expect(choice.value).toBe('mine');
    expect([...choice.options].map((option) => option.text)).toEqual([
      'Keep mine',
      'Use the pack’s',
      'Keep both',
    ]);
    await user.selectOptions(choice, 'both');
    await user.click(screen.getByTestId('bring-in-add-to-mod'));
    expect(addToMod.add).toHaveBeenCalledTimes(1);
    expect([...(addToMod.add.mock.calls[0]?.[1] ?? [])]).toEqual([[clash.key, 'both']]);
    expect(addToMod.add.mock.calls[0]?.[2]).toBeUndefined();
    cleanup();
    renderDialog(stubBringIn(madeUpDataPack()), { addToMod });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(screen.queryByTestId('more-options-bring-in-review')).toBeNull();
  }, 30_000);

  it('offers to add NeoForge to a mod made for Fabric only first, ticked (ADR 0159 D7)', async () => {
    const user = userEvent.setup();
    const addToMod = {
      clashes: vi.fn(() => []),
      offersNeoForge: vi.fn(() => true),
      add: vi.fn<AddToMyMod['add']>(async () => 'Kept open for the test.'),
    };
    renderDialog(stubBringIn(madeUpDataPack()), { openMod: { name: 'Ruby' }, addToMod });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    await user.click(screen.getByTestId('more-options-bring-in-review'));
    const neoforge = screen.getByTestId('bring-in-add-neoforge') as HTMLInputElement;
    expect(neoforge.checked).toBe(true);
    expect(screen.getByText('Add NeoForge to Ruby first')).toBeTruthy();
    expect(
      screen.getByText(
        'This is a NeoForge mod, and Ruby is made for Fabric only. With NeoForge added, Ruby is made for both.',
      ),
    ).toBeTruthy();
    await user.click(screen.getByTestId('bring-in-add-to-mod'));
    expect(addToMod.add.mock.calls[0]?.[3]).toBe(true);
    await user.click(neoforge);
    await user.click(screen.getByTestId('bring-in-add-to-mod'));
    expect(addToMod.add.mock.calls[1]?.[3]).toBe(false);
    cleanup();
    // Nothing offered (a Fabric pack, or a mod made for NeoForge already): no box, no NeoForge.
    const plain = { clashes: vi.fn(() => []), add: vi.fn<AddToMyMod['add']>(async () => null) };
    renderDialog(stubBringIn(madeUpDataPack()), { openMod: { name: 'Ruby' }, addToMod: plain });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    // More options stays open as the user left it.
    expect(screen.getByTestId('bring-in-add-to-mod')).toBeTruthy();
    expect(screen.queryByTestId('bring-in-add-neoforge')).toBeNull();
    await user.click(screen.getByTestId('bring-in-add-to-mod'));
    expect(plain.add.mock.calls[0]?.[3]).toBe(false);
  }, 30_000);

  it('asks Modrinth where a file came from only on the press, and fills the licence', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const file = { ...made, opened: { ...made.opened, sha1: SHA1 } };
    const online = onlineStub();
    renderDialog(stubBringIn(file), { onlinePacks: online });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(screen.getByTestId('bring-in-licence').getAttribute('data-family')).toBe(
      licenceWords(null).family,
    );
    expect(online.calls()).toBe(0);
    await user.click(screen.getByTestId('bring-in-where-from'));
    expect((await screen.findByTestId('bring-in-where-from-sentence')).textContent).toContain(
      'Modrinth knows this file: Made-up Pack 1.0.0 by Ann Example and Bo Example.',
    );
    expect(online.hashes).toEqual([{ sha1: SHA1 }]);
    expect(screen.getByTestId('bring-in-licence').getAttribute('data-family')).toBe(
      licenceWords('CC-BY-4.0').family,
    );
    cleanup();
    renderDialog(stubBringIn(file), { onlinePacks: onlineStub({ known: false }) });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    await user.click(screen.getByTestId('bring-in-where-from'));
    expect((await screen.findByTestId('bring-in-where-from-sentence')).textContent).toBe(
      NOT_FOUND_SENTENCE,
    );
  }, 30_000);

  it('passes what Modrinth found to the writer for the credit', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const file = { ...made, opened: { ...made.opened, sha1: SHA1 } };
    const bringItIn = vi.fn<NonNullable<BringInDialogProps['bringItIn']>>(async () => null);
    renderDialog(stubBringIn(file), { onlinePacks: onlineStub(), bringItIn });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    await user.click(screen.getByTestId('bring-in-where-from'));
    await screen.findByTestId('bring-in-where-from-sentence');
    await user.click(screen.getByTestId('bring-in-bring-it-in'));
    expect(bringItIn.mock.calls[0]?.[1].credit?.name).toBe('Made-up Pack');
    expect(bringItIn.mock.calls[0]?.[0].origin).toBe('file');
  }, 30_000);

  it('goes back to the cards from the review and closes what was opened', async () => {
    const user = userEvent.setup();
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    await user.click(screen.getByTestId('bring-in-back'));
    expect(screen.getByTestId('bring-in-sources')).toBeTruthy();
    expect(platform.close).toHaveBeenCalledWith({ handle: made.opened.handle });
  }, 30_000);
});

describe('the keyboard', () => {
  function Opener(props: { platform: StubBringIn }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
          Bring in a pack or mod
        </button>
        {open && (
          <BringInDialog
            platform={props.platform}
            context={madeUpContext()}
            openMod={null}
            nameError={modNameError}
            mcVersion="26.4"
            testBuild
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }

  it('closes on Escape and gives the focus back to what opened it', async () => {
    const user = userEvent.setup();
    render(<Opener platform={stubBringIn(null)} />);
    const opener = screen.getByTestId('opener');
    await user.click(opener);
    expect(screen.getByTestId('bring-in-dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('bring-in-dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('puts the cards on one Tab stop, the arrow keys moving between them', async () => {
    const user = userEvent.setup();
    renderDialog(stubBringIn(null));
    const grid = within(screen.getByTestId('bring-in-sources')).getByRole('list');
    expect(grid.getAttribute('aria-label')).toBe('Where it comes from');
    const file = screen.getByTestId('bring-in-choose-file');
    const [site] = within(screen.getByTestId('bring-in-source-site')).getAllByRole('link');
    file.focus();
    // Only the current card's controls are in the Tab order.
    expect(site?.getAttribute('tabindex')).toBe('-1');
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(site);
  });
});

describe('a modpack and a Bedrock pack (B1344; ADR 0151 R3, R4)', () => {
  const MODPACK = 'This is a Modrinth modpack, not one pack or mod.';

  it('hands a dropped modpack to the Modpack Studio and closes', async () => {
    const user = userEvent.setup();
    const asked = vi.fn();
    const stop = onOpenModpackBringIn(asked);
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: MODPACK,
      kind: 'modpack',
    }));
    const path = '/home/msm/Downloads/Made-up pack.mrpack';
    const { onClose } = renderDialog(platform, { start: { type: 'path', path } });
    expect((await screen.findByTestId('bring-in-refused')).textContent).toBe(MODPACK);
    const button = screen.getByTestId('bring-in-open-modpack');
    expect(button.textContent).toBe(OPEN_IN_MODPACK_STUDIO);
    await user.click(button);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(takeModpackBringIn()).toEqual({ type: 'path', path });
    expect(onClose).toHaveBeenCalledTimes(1);
    stop();
  });

  it('hands the Modpack Studio the file main’s refusal names, with no second picker (B1353)', async () => {
    const user = userEvent.setup();
    const stop = onOpenModpackBringIn(() => {});
    const path = '/home/msm/Downloads/Picked pack.mrpack';
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: MODPACK,
      kind: 'modpack',
      path,
    }));
    const { onClose } = renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await user.click(await screen.findByTestId('bring-in-open-modpack'));
    expect(takeModpackBringIn()).toEqual({ type: 'path', path });
    expect(onClose).toHaveBeenCalledTimes(1);
    stop();
  });

  it('opens the Modpack Studio’s own picker for a modpack the window holds no path of', async () => {
    const user = userEvent.setup();
    const stop = onOpenModpackBringIn(() => {});
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: MODPACK,
      kind: 'modpack',
    }));
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await user.click(await screen.findByTestId('bring-in-open-modpack'));
    expect(takeModpackBringIn()).toEqual({ type: 'pick' });
    stop();
  });

  it('offers no Modpack Studio for any other refusal', async () => {
    const user = userEvent.setup();
    const platform = stubBringIn(null, async () => ({
      ok: false,
      cancelled: false,
      reason: 'This is a world, not a pack.',
      kind: 'world',
    }));
    renderDialog(platform);
    await user.click(screen.getByTestId('bring-in-choose-file'));
    await screen.findByTestId('bring-in-refused');
    expect(screen.queryByTestId('bring-in-open-modpack')).toBeNull();
  });

  it('shows a Bedrock add-on’s own card in place of What this pack is made of', async () => {
    const user = userEvent.setup();
    const facts = await windowAddonFacts();
    const made = madeUpBedrockAddon(facts);
    const platform = stubBringIn(made);
    renderDialog(platform, {
      context: madeUpContext({ loadBedrockFacts: async () => facts }),
      onlinePacks: onlineStub(),
    });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    const review = await screen.findByTestId('bring-in-review', {}, { timeout: 20_000 });
    expect(screen.getByTestId('bring-in-review-name').textContent).toBe('MSM made-up looks');
    expect(screen.getByTestId('bring-in-what').textContent).toMatch(
      /^A Bedrock add-on, version 1\.2\.3: \d+ files, /,
    );
    expect(within(review).queryByTestId('bring-in-made-of')).toBeNull();
    const card = within(review).getByTestId('bring-in-bedrock');
    expect(within(card).getByText(bedrockHeading(true))).toBeTruthy();
    expect(screen.getByTestId('bring-in-bedrock-summary').textContent).toMatch(/^2 pictures/);
    // A new mod from a Bedrock pack is a Bedrock project (ADR 0160 D4): the behaviour pack's
    // files come in whole, and the note says what a Java mod does with them (R-h).
    for (const id of ['own-pictures', 'sounds', 'words', 'own']) {
      expect(screen.getByTestId(`bring-in-bedrock-group-${id}`)).toBeTruthy();
    }
    expect(screen.queryByTestId('bring-in-bedrock-group-behaviour')).toBeNull();
    expect(screen.getByTestId('bring-in-bedrock-note-own-pictures').textContent).toContain(
      'Set up Minecraft',
    );
    expect(screen.getByTestId('bring-in-bedrock-note-own').textContent).toBe(BEDROCK_OWN_WORDS);
    // Modrinth has no Bedrock packs, so it is not asked; no path shows.
    expect(screen.queryByTestId('bring-in-where-from')).toBeNull();
    expect(review.textContent).not.toContain(facts.paths.resources.blockTextures);
    expect((screen.getByTestId('bring-in-name') as HTMLInputElement).value).toBe(
      'MSM made-up looks',
    );
  }, 30_000);

  it('matches pictures to Minecraft’s when the user’s Minecraft is listed', async () => {
    const user = userEvent.setup();
    const facts = await windowAddonFacts();
    const block = facts.reading?.pictureFolders.blockTextures as string;
    const listing = {
      version: 'msm-made-up',
      jar: [{ path: `assets/minecraft/textures/${block}/soft_stone.png`, size: 1 }],
      store: [],
    };
    renderDialog(stubBringIn(madeUpBedrockAddon(facts)), {
      context: madeUpContext({
        loadBedrockFacts: async () => facts,
        loadListing: async () => listing,
      }),
    });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    const matched = await screen.findByTestId(
      'bring-in-bedrock-group-matched',
      {},
      { timeout: 20_000 },
    );
    expect(matched.textContent).toContain('soft stone');
    expect(matched.textContent).toContain('changes Minecraft’s picture');
  }, 30_000);

  it('says a Bedrock pack cannot be read when the version has no Bedrock facts', async () => {
    const user = userEvent.setup();
    const facts = await windowAddonFacts();
    const platform = stubBringIn(madeUpBedrockAddon(facts));
    renderDialog(platform, { context: madeUpContext({ loadBedrockFacts: async () => null }) });
    await user.click(screen.getByTestId('bring-in-choose-file'));
    expect((await screen.findByTestId('bring-in-refused')).textContent).toBe(
      'This is a Bedrock pack, but MSM could not read it.',
    );
    expect(platform.close).toHaveBeenCalled();
  });
});
