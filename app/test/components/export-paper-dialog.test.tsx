// @vitest-environment happy-dom
/**
 * Export as a Paper plugin in the app (B788, ADR 0134): the card **What your server gets** from
 * the exporter's own check (a game exports; a mod with a block is refused with its name; a game
 * with Rules shows the sentence; a Minecraft without Paper shows the plain reason and no button),
 * the card following edits, the hub's pill on the Test and share tab, the five Paper settings
 * under More options, and every new sentence in plain words.
 */
import type { Element, Json, Project } from '@msm/core';
import { utf8 } from '@msm/core';
import { checkPaperPlugin } from '@msm/exporters/paper-plugin';
import type { OutputFile, ResourceLocation, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ExportPaperDialog from '../../src/renderer/src/components/ExportPaperDialog';
import {
  PAPER_WORDS,
  paperCard,
  paperPill,
} from '../../src/renderer/src/components/export-paper-model';
import {
  type HubContextValue,
  HubProvider,
} from '../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { TestShareTab } from '../../src/renderer/src/gamehub/tabs/TestShareTab';
import { PLAIN_PROBLEMS } from '../../src/renderer/src/session/plain-problems';
import type { PaperPluginPreview } from '../../src/renderer/src/session/project-session';
import type { GameParts } from '../../src/renderer/src/studios/games/game-sections/fields';
import {
  ChestMenuSetting,
  freshWorldNotNow,
  GamePaperSettings,
  HeartsPaperSetting,
  withPaperSetting,
} from '../../src/renderer/src/studios/games/game-sections/PaperSettings';
import type { JsonObject } from '../../src/renderer/src/studios/games/games-model';
import { expectPlain, leaksIn } from './plain-sweep';

afterEach(cleanup);

const paperTarget = builtInTargets.find((bundle) => bundle.target.paper !== undefined)
  ?.target as Target;
const noPaperTarget = builtInTargets.find((bundle) => bundle.target.paper === undefined)?.target;

const file = (
  path: string,
  contents: Json,
  layer: OutputFile['layer'] = 'datapack',
): OutputFile => ({
  path,
  contents,
  layer,
});

/** A game's lowered files: a function, its Paper settings and one command. */
const GAME_FILES: OutputFile[] = [
  file('data/arena/function/start.mcfunction', utf8.encode('say start\n') as unknown as Json),
  file(
    'msm/arena/paper/duel.json',
    {
      format: 1,
      game: 'arena:duel',
      name: 'Duel',
      protect_blocks: { break: [], place: [] },
      no_death_screen: true,
      real_time_ban: { seconds: 3600 },
      chest_menus: [{ what: 'shop', shop: 0, name: 'Armoury' }, { what: 'kit_choice' }],
    },
    'msm',
  ),
  file(
    'msm/arena/command/duel.json',
    { name: 'duel', aliases: ['d'], function: 'arena:start', permission: 2 },
    'msm',
  ),
];

const ELEMENTS: Record<string, ResourceLocation> = {
  'msm/arena/block/ruby_block.json': 'arena:ruby_block' as ResourceLocation,
};

const projectWith = (...elements: Element[]): Project =>
  ({
    formatVersion: 1,
    name: 'Arena',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'arena', elements, assets: [] }],
  }) as unknown as Project;

const block: Element = {
  formatVersion: 1,
  id: 'arena:ruby_block' as ResourceLocation,
  kind: 'msm:block',
  data: { display_name: 'Ruby block' },
  meta: {},
} as unknown as Element;

const previewOf = (files: OutputFile[], target: Target = paperTarget): PaperPluginPreview => ({
  check: checkPaperPlugin({ files, target, elementOf: (path) => ELEMENTS[path] }),
  fileName: 'arena-1.0.0-paper.jar',
});

const GAME = previewOf(GAME_FILES);
const REFUSED = previewOf([...GAME_FILES, file('msm/arena/block/ruby_block.json', {}, 'msm')]);
const RULES = previewOf([
  ...GAME_FILES,
  file('msm/arena/command/msm_signal.json', { name: 'msm_signal_arena' }, 'msm'),
  file('msm/arena/script/rules/book.ts', utf8.encode('// rules') as unknown as Json, 'msm'),
]);

function openDialog(preview: () => Promise<PaperPluginPreview>, project = projectWith(block)) {
  const onExport = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <ExportPaperDialog project={project} preview={preview} onExport={onExport} onClose={onClose} />,
  );
  return { onExport, onClose, view };
}

const card = async (): Promise<HTMLElement> => {
  const found = await screen.findByTestId('paper-card');
  await waitFor(() => expect(found.dataset.state).toBe('ready'));
  return found;
};

describe('the card What your server gets', () => {
  it('shows what a game gets on a Paper server, and Export runs the export', async () => {
    const { onExport } = openDialog(async () => GAME);
    const shown = await card();
    expect(screen.getByTestId('paper-card-command-list').textContent).toContain(
      '/duel (also /d), for operators',
    );
    const extras = screen.getByTestId('paper-card-extra-list').textContent ?? '';
    expect(extras).toContain('Duel: blocks are broken and placed only where the game allows it.');
    expect(extras).toContain('no death screen');
    expect(extras).toContain('banned from the server for 1 hour');
    expect(extras).toContain('Armoury opens as a chest menu');
    expect(extras).toContain('choose their kit from a chest menu');
    expect(screen.getByTestId('paper-card-data-pack').textContent).toContain('1 file');
    expect(screen.getByTestId('paper-card-where').textContent).toContain(PAPER_WORDS.whereItGoes);
    expect(screen.getByTestId('paper-card-world-types').textContent).toBe(PAPER_WORDS.worldTypes);
    expect(screen.queryByTestId('paper-card-refusals')).toBeNull();
    expectPlain(screen.getByTestId('paper-dialog'));
    expect(shown.textContent).not.toContain('Good to know');
    fireEvent.click(screen.getByTestId('paper-dialog-export'));
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it('refuses a mod with a block of its own, naming it, with no button', async () => {
    openDialog(async () => REFUSED);
    await card();
    expect(screen.getByTestId('paper-card-refusal-list').textContent).toContain(
      'Ruby block needs MSM’s Fabric mod, so it cannot go into a Paper plugin.',
    );
    expect(screen.queryByTestId('paper-dialog-export')).toBeNull();
    expect(screen.queryByTestId('paper-card-where')).toBeNull();
    expectPlain(screen.getByTestId('paper-dialog'));
  });

  it('says a game with Rules does not run them on Paper yet', async () => {
    openDialog(async () => RULES);
    await card();
    expect(screen.getByTestId('paper-card-warning-list').textContent).toContain(
      'Rules do not run on a Paper server yet.',
    );
    // The signal command is carried but not listed as one players type.
    expect(screen.getByTestId('paper-card-command-list').textContent).not.toContain('signal');
    expect(screen.getByTestId('paper-dialog-export')).toBeTruthy();
    expectPlain(screen.getByTestId('paper-dialog'));
  });

  it('shows a Minecraft without Paper the plain reason and no button', async () => {
    if (noPaperTarget === undefined) return;
    openDialog(async () => previewOf(GAME_FILES, noPaperTarget));
    await card();
    expect(screen.getByTestId('paper-card-no-paper').textContent).toContain(
      'PaperMC makes Paper only for released versions',
    );
    expect(screen.queryByTestId('paper-dialog-export')).toBeNull();
    expect(screen.queryByTestId('paper-card-commands')).toBeNull();
    expectPlain(screen.getByTestId('paper-dialog'));
  });

  it('follows edits while it is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let answer = GAME;
      const preview = vi.fn(async () => answer);
      const { view } = openDialog(preview, projectWith());
      await card();
      expect(screen.queryByTestId('paper-card-refusals')).toBeNull();
      answer = REFUSED;
      view.rerender(
        <ExportPaperDialog
          project={projectWith(block)}
          preview={preview}
          onExport={() => {}}
          onClose={() => {}}
        />,
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      await screen.findByTestId('paper-card-refusals');
      expect(preview).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says so when the mod cannot be checked', async () => {
    openDialog(async () => {
      throw new Error('broken');
    });
    expect((await screen.findByRole('alert')).textContent).toBe(PAPER_WORDS.failed);
    expect(screen.queryByTestId('paper-dialog-export')).toBeNull();
  });
});

describe('the pill', () => {
  it('is "Works on Paper servers." or the first reason it does not', () => {
    expect(paperPill(GAME, projectWith())).toBe('Works on Paper servers.');
    expect(paperPill(REFUSED, projectWith(block))).toBe(
      'Ruby block needs MSM’s Fabric mod, so it cannot go into a Paper plugin.',
    );
    if (noPaperTarget !== undefined) {
      expect(paperPill(previewOf(GAME_FILES, noPaperTarget), null)).toContain('released versions');
    }
  });

  it('is computed from the same check as the card', () => {
    expect(paperCard(GAME, null).ok).toBe(GAME.check.ok);
    expect(paperCard(REFUSED, null).ok).toBe(REFUSED.check.ok);
  });

  it('is the Paper row’s state on the Test and share tab', async () => {
    const game = {
      formatVersion: 1,
      id: 'arena:duel' as ResourceLocation,
      kind: 'msm:game',
      data: { name: 'Duel', type: 'duels' },
      meta: {},
    } as unknown as Element;
    const value: HubContextValue = {
      project: projectWith(game),
      game,
      selectedId: null,
      selectedPointer: null,
      studio: null,
      onOpen: () => {},
      onMakeNew: () => {},
      actions: { onExportPaperPlugin: () => {} },
      paperCheck: async () => GAME,
    };
    render(
      <HubProvider value={value}>
        <TestShareTab />
      </HubProvider>,
    );
    const state = screen.getByTestId('game-hub-share-export-paper-plugin-state');
    expect(state.textContent).toBe(PAPER_WORDS.checking);
    await waitFor(() => expect(state.textContent).toBe('Works on Paper servers.'), {
      timeout: 3000,
    });
    expectPlain(screen.getByTestId('game-hub-share-export-paper-plugin'));
  });
});

describe('the Paper export problems in plain words', () => {
  it('has words for every code of the Paper check, with no id', () => {
    for (const code of [
      'export.no-paper-target',
      'export.paper.fabric-only',
      'export.paper.rules-not-run',
      'export.paper.resource-pack-apart',
      'export.paper.plain-argument',
      'export.paper.runtime-missing',
    ]) {
      const words = PLAIN_PROBLEMS[code]?.words('Ruby block');
      expect(words, code).toBeTruthy();
    }
  });
});

/** A game's Studio parts over plain data, recording each set. */
function partsOf(game: JsonObject) {
  const sets: { path: readonly (string | number)[]; value: Json | undefined }[] = [];
  const parts = {
    game,
    roles: [],
    studio: {} as GameParts['studio'],
    set: (path: readonly (string | number)[], value: Json | undefined) => {
      sets.push({ path, value });
    },
  } satisfies GameParts;
  return { parts, sets };
}

describe('the five Paper settings under More options', () => {
  it('turns a game setting on and takes on_paper away with the last one', () => {
    expect(withPaperSetting(undefined, 'protect_blocks', true, ['protect_blocks'])).toEqual({
      protect_blocks: true,
    });
    expect(
      withPaperSetting({ protect_blocks: true }, 'protect_blocks', false, ['protect_blocks']),
    ).toBeUndefined();
    expect(
      withPaperSetting({ protect_blocks: true, no_death_screen: true }, 'protect_blocks', false, [
        'protect_blocks',
        'no_death_screen',
      ]),
    ).toEqual({ no_death_screen: true });
  });

  it('shows the game’s three in plain words, each only on a Paper server', () => {
    const { parts, sets } = partsOf({ name: 'Duel', on_paper: { no_death_screen: true } });
    render(<GamePaperSettings parts={parts} />);
    const section = screen.getByTestId('game-paper');
    expect((screen.getByTestId('game-paper-no-death-screen') as HTMLInputElement).checked).toBe(
      true,
    );
    expect(screen.getAllByText('Only on a Paper server with this game’s plugin.')).toHaveLength(3);
    fireEvent.click(screen.getByTestId('game-paper-protect-blocks'));
    expect(sets.at(-1)).toEqual({
      path: ['on_paper'],
      value: { no_death_screen: true, protect_blocks: true },
    });
    fireEvent.click(screen.getByTestId('game-paper-no-death-screen'));
    expect(sets.at(-1)).toEqual({ path: ['on_paper'], value: undefined });
    expect(leaksIn(section)).toEqual([]);
  });

  it('does not offer a fresh world with own islands, kept changes or a main lobby', () => {
    expect(freshWorldNotNow({ mechanics: [{ type: 'own_islands' }] })).toContain('own islands');
    expect(freshWorldNotNow({ keeps: ['border'] })).toContain('keeps some of its changes');
    expect(freshWorldNotNow({ behind: 'arena:hub' })).toContain('main lobby');
    expect(freshWorldNotNow({})).toBeNull();
    const { parts } = partsOf({ keeps: ['border'] });
    render(<GamePaperSettings parts={parts} />);
    expect(screen.queryByTestId('game-paper-fresh-world')).toBeNull();
    expect(screen.getByTestId('game-paper-fresh-world-words').textContent).toContain(
      'not offered here',
    );
    expectPlain(screen.getByTestId('game-paper'));
  });

  it('offers the real-time ban only when players are kept out', () => {
    const hearts = (data: JsonObject) => {
      const { parts, sets } = partsOf({ mechanics: [data] });
      render(<HeartsPaperSetting parts={parts} mechanic={{ type: 'hearts', index: 0, data }} />);
      return sets;
    };
    hearts({ type: 'hearts', at_zero: 'spectate' });
    expect(screen.queryByTestId('game-hearts-paper-ban')).toBeNull();
    expect(screen.getByTestId('game-hearts-paper-ban-words').textContent).toContain(
      'needs players kept out',
    );
    cleanup();
    const sets = hearts({ type: 'hearts', at_zero: 'kept_out', kept_out_seconds: 3600 });
    fireEvent.click(screen.getByTestId('game-hearts-paper-ban'));
    expect(sets.at(-1)).toEqual({
      path: ['mechanics', 0, 'on_paper'],
      value: { real_time_ban: true },
    });
    expectPlain(document.body);
  });

  it('offers a chest menu on a menu shop and the kit choice, never on a trader', () => {
    const shop = { name: 'Armoury', way: 'menu' } as JsonObject;
    const { parts, sets } = partsOf({ mechanics: [{ type: 'shop', shops: [shop] }] });
    render(
      <ChestMenuSetting
        parts={parts}
        value={shop}
        path={['mechanics', 0, 'shops', 0]}
        field="mechanics[shop].shops[].on_paper.chest_menu"
        testId="menu"
      />,
    );
    fireEvent.click(screen.getByTestId('menu'));
    expect(sets.at(-1)).toEqual({
      path: ['mechanics', 0, 'shops', 0, 'on_paper'],
      value: { chest_menu: true },
    });
    cleanup();
    render(
      <ChestMenuSetting
        parts={parts}
        value={{ name: 'Smith', way: 'trader' }}
        path={['mechanics', 0, 'shops', 1]}
        field="mechanics[shop].shops[].on_paper.chest_menu"
        testId="menu"
        trader
      />,
    );
    expect(screen.queryByTestId('menu')).toBeNull();
    expect(screen.getByTestId('menu-words').textContent).toContain('own trading screen');
    expectPlain(document.body);
  });
});
