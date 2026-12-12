// @vitest-environment happy-dom
/**
 * **A copy for my game** (ADR 0151 R2 as amended after B1341; B1258): the licence's rule on each
 * family (Save it as a file… only where a changed copy may be shared, else the words and no
 * button), the signed mod's line, the copy's counts in words, Play with it and Put the original
 * back over made-up answers. The mod is MSM's own made-up one.
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type AddOn,
  playsWithChangedCopy,
  setPlayWithChangedCopy,
} from '../../../src/renderer/src/bring-in/add-on-play';
import type { MadeChangedCopy } from '../../../src/renderer/src/bring-in/changed-jar-plan';
import { LICENCE_FAMILIES } from '../../../src/renderer/src/bring-in/licences';
import type { WhatsInModHost } from '../../../src/renderer/src/whats-in-mod/parts';
import {
  ChangedCopyBody,
  type ChangedCopyBodyProps,
  MAKE_CHANGED_COPY,
  mayShareChangedCopy,
  part,
  SIGNED_LINE,
} from '../../../src/renderer/src/whats-in-mod/parts/changed-jar.part';

afterEach(cleanup);

/** One licence id of each family (`licenceFamily` of `@msm/interop`). */
const LICENCE_OF_FAMILY: Readonly<Record<string, string | undefined>> = {
  'public-domain': 'CC0-1.0',
  open: 'MIT',
  credit: 'CC-BY-4.0',
  'open-same-licence': 'GPL-3.0-only',
  'non-commercial': 'CC-BY-NC-4.0',
  'no-derivatives': 'CC-BY-ND-4.0',
  'all-rights-reserved': 'LicenseRef-All-Rights-Reserved',
  'own-terms': 'LicenseRef-My-Own-Terms',
  none: undefined,
};

function addOnWith(licence: string | undefined): AddOn {
  return {
    name: 'Made-up mod',
    namespaces: ['msm_made_up_mod'],
    base: { original: 'original/made-up-1.0.0.jar' },
    record: {
      name: 'Made-up mod',
      authors: ['MSM test'],
      licence: licence === undefined ? {} : { id: licence },
      sha512: 'd'.repeat(128),
      fileName: 'made-up-1.0.0.jar',
      kind: 'fabric-mod',
      broughtIn: '2026-12-12T00:00:00.000Z',
      base: { original: 'original/made-up-1.0.0.jar' },
    },
  };
}

const MADE: MadeChangedCopy = {
  plan: {
    put: [],
    remove: ['data/m/advancement/recipes/misc/wand.json', 'data/m/recipe/wand.json'],
    replaced: ['assets/m/textures/block/glow.png', 'data/m/recipe/glow.json'],
    added: ['data/m/loot_table/new.json'],
    merged: [],
    takenOut: ['data/m/recipe/wand.json'],
    withIt: ['data/m/advancement/recipes/misc/wand.json'],
    notHeld: [],
  },
  copy: {
    ok: true,
    fileName: 'made-up-1.0.0-changed.jar',
    bytes: new Uint8Array([1]),
    sha512: 'e'.repeat(128),
    baseFileName: 'made-up-1.0.0.jar',
    counts: { copied: 10, replaced: 2, added: 1, removed: 2 },
    signed: true,
  },
};

function renderBody(overrides: Partial<ChangedCopyBodyProps> = {}) {
  const props: ChangedCopyBodyProps = {
    host: {} as WhatsInModHost,
    addOn: addOnWith('MIT'),
    made: null,
    busy: false,
    said: null,
    folders: null,
    chosen: '',
    places: [],
    onMake: vi.fn(),
    onPlay: vi.fn(),
    onStopPlaying: vi.fn(),
    onChooseGame: vi.fn(),
    onChoose: vi.fn(),
    onPutIn: vi.fn(),
    onPutBack: vi.fn(),
    onSave: vi.fn(),
    ...overrides,
  };
  render(<ChangedCopyBody {...props} />);
  return props;
}

describe('the licence’s rule', () => {
  it('lets a changed copy be saved only under an open, same-licence, credit or public domain licence', () => {
    const shares = Object.fromEntries(
      LICENCE_FAMILIES.map((family) => [
        family,
        mayShareChangedCopy(addOnWith(LICENCE_OF_FAMILY[family])),
      ]),
    );
    expect(shares).toEqual({
      'public-domain': true,
      open: true,
      credit: true,
      'open-same-licence': true,
      'non-commercial': false,
      'no-derivatives': false,
      'all-rights-reserved': false,
      'own-terms': false,
      none: false,
    });
  });

  it('shows Save it as a file… with what a credit licence asks, and none under all rights reserved', async () => {
    renderBody({ addOn: addOnWith('CC-BY-4.0'), made: MADE });
    expect(screen.getByTestId('changed-copy-save')).toBeTruthy();
    expect(screen.getByTestId('changed-copy-credit').textContent).toContain('name MSM test');
    cleanup();
    renderBody({ addOn: addOnWith('LicenseRef-All-Rights-Reserved'), made: MADE });
    expect(screen.queryByTestId('changed-copy-save')).toBeNull();
    expect((await screen.findByTestId('changed-copy-not-shared')).textContent).toBe(
      'Your changed copy of Made-up mod goes only into your own games: its licence does not let a changed copy be saved or shared as a file. Ask its author if you want to share it.',
    );
    // Play and Put it in my game are never refused: the user's own game.
    expect(screen.getByTestId('changed-copy-play')).toBeTruthy();
    expect(screen.getByTestId('changed-copy-put-in')).toBeTruthy();
  });
});

describe('the part', () => {
  it('says what the copy holds, that a signed mod’s copy is not signed, and offers its buttons', async () => {
    const props = renderBody({ made: MADE });
    expect(screen.getByTestId('changed-copy-made').textContent).toBe(
      'Your changed copy is ready: 2 files changed, 1 added and 2 taken out. The advancements that unlock the recipes taken out go too, as the game needs.',
    );
    expect(screen.getByTestId('changed-copy-signed').textContent).toBe(SIGNED_LINE);
    await userEvent.click(screen.getByText(MAKE_CHANGED_COPY));
    await userEvent.click(screen.getByText('Play with it'));
    await userEvent.click(screen.getByText('Put it in my game…'));
    expect(props.onMake).toHaveBeenCalledOnce();
    expect(props.onPlay).toHaveBeenCalledOnce();
    expect(props.onChooseGame).toHaveBeenCalledOnce();
  });

  it('lists the games to choose from, and each game with a copy with Put the original back', async () => {
    const place = {
      folderId: 'game-1',
      folderName: 'My Fabric game',
      fileName: 'made-up-1.0.0-changed.jar',
      at: '2026-12-12T10:00:00.000Z',
    };
    const props = renderBody({
      made: MADE,
      folders: [
        { id: 'game-1', name: 'My Fabric game' },
        { id: 'game-2', name: 'Another game' },
      ],
      chosen: 'game-1',
      places: [place],
    });
    await userEvent.click(screen.getByLabelText('Another game'));
    expect(props.onChoose).toHaveBeenCalledWith('game-2');
    await userEvent.click(screen.getByText('Put it in'));
    expect(props.onPutIn).toHaveBeenCalledOnce();
    expect(screen.getByTestId('changed-copy-places').textContent).toContain(
      'Your changed copy is in My Fabric game.',
    );
    await userEvent.click(screen.getByText('Put the original back'));
    expect(props.onPutBack).toHaveBeenCalledWith(place);
  });

  it('says when Play puts the copy in, and goes back to the add-on on a press', async () => {
    const addOn = addOnWith('MIT');
    setPlayWithChangedCopy(addOn, async () => 'not used');
    renderBody({ addOn, onStopPlaying: () => setPlayWithChangedCopy(addOn, null) });
    expect(screen.getByTestId('changed-copy-plays').textContent).toContain(
      'Play puts your changed copy in place of Made-up mod.',
    );
    await userEvent.click(screen.getByText('Play with your add-on instead'));
    expect(playsWithChangedCopy(addOn)).toBe(false);
    expect(screen.queryByTestId('changed-copy-plays')).toBeNull();
  });

  it('shows on an add-on with its own copy of the mod only', () => {
    const host = (settings: Record<string, unknown>) => ({ project: { settings } }) as never;
    expect(part.shows({} as never, host({}))).toBe(false);
    const record = { ...addOnWith('MIT').record };
    expect(
      part.shows(
        {} as never,
        host({ 'msm.source': [record], 'msm.addOn': { namespaces: ['msm_made_up_mod'] } }),
      ),
    ).toBe(true);
  });

  it('shows on an add-on over a Modrinth-pinned mod, and says it downloads it first (B1350)', () => {
    const host = (settings: Record<string, unknown>) => ({ project: { settings } }) as never;
    const modrinth = {
      projectId: 'MSMmadeUp',
      versionId: 'MSMv1000',
      title: 'Made-up mod',
      fileName: 'made-up-1.0.0.jar',
      url: 'https://cdn.modrinth.com/data/MSMmadeUp/versions/MSMv1000/made-up-1.0.0.jar',
      sha1: 'a'.repeat(40),
      sha512: 'd'.repeat(128),
      size: 3,
    };
    const record = { ...addOnWith('MIT').record, base: { modrinth } };
    expect(
      part.shows(
        {} as never,
        host({ 'msm.source': [record], 'msm.addOn': { namespaces: ['msm_made_up_mod'] } }),
      ),
    ).toBe(true);
    renderBody({ addOn: { ...addOnWith('MIT'), record, base: { modrinth } } });
    expect(screen.getByTestId('changed-copy-part').textContent).toContain(
      'MCSuperMods downloads Made-up mod from Modrinth first, and checks it is the file your add-on changes.',
    );
    cleanup();
    renderBody();
    expect(screen.getByTestId('changed-copy-part').textContent).not.toContain('Modrinth');
  });
});
