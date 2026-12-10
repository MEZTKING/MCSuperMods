// @vitest-environment happy-dom
/**
 * Export as a Paper plugin in the app (B788, ADR 0134): the card **What your server gets** from
 * the exporter's own check (a game exports; a mod with a block is refused with its name; a game
 * with Rules lists them under Your rules with how each runs, the counts and the limits they
 * meet, ADR 0144 D10; a Minecraft without Paper shows the plain reason and no button),
 * the card following edits, the hub's pill on the Test and share tab, the five Paper settings
 * under More options, and every new sentence in plain words.
 */
import type { Element, Json, Project } from '@msm/core';
import { utf8 } from '@msm/core';
import { checkPaperPlugin, type PaperRule } from '@msm/exporters/paper-plugin';
import type { OutputFile, ResourceLocation, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ExportPaperDialog from '../../src/renderer/src/components/ExportPaperDialog';
import {
  PAPER_CODES,
  PAPER_WORDS,
  paperCard,
  paperPill,
  refusalWords,
  ruleLimitWords,
  rulesCountWords,
  ruleWords,
} from '../../src/renderer/src/components/export-paper-model';
import {
  type HubContextValue,
  HubProvider,
} from '../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { TestShareTab } from '../../src/renderer/src/gamehub/tabs/TestShareTab';
import { PLAIN_PROBLEMS } from '../../src/renderer/src/session/plain-problems';
import type { PaperPluginPreview } from '../../src/renderer/src/session/project-session';
import { withVersionWords } from '../../src/renderer/src/session/version-words';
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

/** The preview as the session makes it: the check, its not-yet words said for the version. */
const previewOf = (files: OutputFile[], target: Target = paperTarget): PaperPluginPreview => {
  const check = checkPaperPlugin({ files, target, elementOf: (path) => ELEMENTS[path] });
  const backTo = target.id === paperTarget.id ? null : paperTarget.mcVersion;
  return {
    check: {
      ...check,
      problems: withVersionWords(check.problems, target, { paper: backTo, 'java-project': null }),
    },
    fileName: 'arena-1.0.0-paper.jar',
  };
};

const GAME = previewOf(GAME_FILES);
const REFUSED = previewOf([...GAME_FILES, file('msm/arena/block/ruby_block.json', {}, 'msm')]);
/** A rule book's sidecar (ADR 0144 A3) with a rule on each route, and one left out. */
const RULES = previewOf([
  ...GAME_FILES,
  file(
    'msm/arena/paper/rules/book.json',
    {
      format: 1,
      hooks: [],
      rules: [
        {
          datapack: 'function',
          fabric: 'script',
          key: 'join_red',
          paper: 'function',
          sentence: 'When a player enters the arena: join team Red.',
        },
        {
          datapack: 'left_out',
          fabric: 'script',
          key: 'crafted',
          needs: "This rule needs MSM's Fabric mod or a Paper server.",
          paper: 'script',
          sentence: 'When a player crafts something: say Well made.',
        },
        {
          datapack: 'left_out',
          fabric: 'script',
          key: 'glow',
          needs: "Playing an animation needs MSM's Fabric mod.",
          paper: 'left_out',
          sentence: 'When a player uses any mob: play an animation.',
        },
      ],
    },
    'msm',
  ),
]);

const rule = (key: string, trigger: string, steps: Json[], enabled = true): Json => ({
  key,
  enabled,
  when: { trigger },
  do: steps,
});

const book = (...rules: Json[]): Element =>
  ({
    formatVersion: 1,
    id: 'arena:book' as ResourceLocation,
    kind: 'msm:rules',
    data: { rules },
    meta: {},
  }) as unknown as Element;

const paperRule = (
  key: string,
  route: PaperRule['route'],
  sentence = `When ${key} happens: do it.`,
): PaperRule => ({ key, sentence, route });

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

  it('lists Your rules: each rule with how it runs, the counts, and the export goes ahead', async () => {
    openDialog(async () => RULES);
    await card();
    expect(screen.getByTestId('paper-card-rules').textContent).toContain('Your rules');
    expect(screen.getByTestId('paper-card-rules-count').textContent).toBe(
      '2 rules run on your server: 1 from the data pack and 1 by the plugin. 1 rule is left out, named below.',
    );
    const lines = [...screen.getByTestId('paper-card-rule-list').querySelectorAll('li')].map(
      (line) => line.textContent,
    );
    expect(lines).toEqual([
      'When a player enters the arena: join team Red. Plays from the data pack, even without the plugin.',
      'When a player crafts something: say Well made. Runs on your server.',
      'When a player uses any mob: play an animation. Left out on your server: Playing an animation needs MSM’s Fabric mod.',
    ]);
    // A rule left out is named under Your rules, not again as a warning; the export still runs.
    expect(screen.queryByTestId('paper-card-warnings')).toBeNull();
    expect(screen.getByTestId('paper-dialog-export')).toBeTruthy();
    expectPlain(screen.getByTestId('paper-dialog'));
  });

  it('has no Your rules for a mod without rules', async () => {
    openDialog(async () => GAME);
    await card();
    expect(screen.queryByTestId('paper-card-rules')).toBeNull();
  });

  it('says the limits of a Paper server under the rules that meet them', async () => {
    const project = projectWith(
      book(
        rule('crafted', 'player_crafted', [{ step: 'say' }]),
        rule('glow', 'any_block_placed', [{ step: 'say' }]),
      ),
    );
    openDialog(async () => RULES, project);
    await card();
    // The crafting rule runs on the server; the placed-block rule ("glow") is left out there.
    expect(screen.getAllByTestId('paper-card-rule-limit').map((line) => line.textContent)).toEqual([
      PAPER_WORDS.craftingLimit,
    ]);
    expectPlain(screen.getByTestId('paper-dialog'));
  });
});

describe('the words of Your rules', () => {
  it('says each route in the card’s words', () => {
    expect(ruleWords(paperRule('a', 'function')).state).toBe(
      'Plays from the data pack, even without the plugin.',
    );
    expect(ruleWords(paperRule('a', 'script')).state).toBe('Runs on your server.');
    expect(ruleWords(paperRule('a', 'event')).state).toBe('Runs on your server.');
    expect(
      ruleWords({ ...paperRule('a', 'left_out'), needs: "It needs MSM's Fabric mod." }),
    ).toEqual({
      sentence: 'When a happens: do it.',
      runs: false,
      state: 'Left out on your server: It needs MSM’s Fabric mod.',
    });
    expect(ruleWords(paperRule('a', 'left_out')).state).toBe(
      'Left out on your server: This rule needs MSM’s Fabric mod.',
    );
  });

  it('counts the rules that run, by how, and the ones left out', () => {
    const fn = paperRule('f', 'function');
    const script = paperRule('s', 'script');
    const event = paperRule('e', 'event');
    const out = paperRule('o', 'left_out');
    expect(rulesCountWords([])).toBeNull();
    expect(rulesCountWords([fn])).toBe('1 rule runs on your server, from the data pack.');
    expect(rulesCountWords([fn, fn])).toBe('2 rules run on your server, from the data pack.');
    expect(rulesCountWords([script, event])).toBe('2 rules run on your server, by the plugin.');
    expect(rulesCountWords([fn, fn, script])).toBe(
      '3 rules run on your server: 2 from the data pack and 1 by the plugin.',
    );
    expect(rulesCountWords([fn, out, out])).toBe(
      '1 rule runs on your server, from the data pack. 2 rules are left out, named below.',
    );
    expect(rulesCountWords([out])).toBe(
      'None of your rules runs on your server. 1 rule is left out, named below.',
    );
  });

  it('agrees with the exporter’s own count (export.paper.rules-run)', () => {
    const info = RULES.check.problems.find((one) => one.code === PAPER_CODES.rulesRun);
    expect(info?.message).toContain('2 rules run on your server: 1 as');
    expect(paperCard(RULES, null).rulesCount).toContain('2 rules run on your server: 1 from');
    expect(
      RULES.check.problems.filter((one) => one.code === PAPER_CODES.ruleNeedsMod),
    ).toHaveLength(1);
  });

  it('names a limit only for a rule that runs on the server and is turned on', () => {
    const rules = [
      paperRule('craft', 'script'),
      paperRule('boom', 'script'),
      paperRule('put', 'event'),
    ];
    const all = projectWith(
      book(
        rule('craft', 'player_crafted', []),
        rule('boom', 'explosion', [
          { step: 'if', do: [{ step: 'say' }], else: [{ step: 'keep_blocks_safe' }] },
        ]),
        rule('put', 'any_block_placed', []),
      ),
    );
    expect(ruleLimitWords(rules, all)).toEqual([
      PAPER_WORDS.craftingLimit,
      PAPER_WORDS.explosionLimit,
      PAPER_WORDS.placedLimit,
    ]);
    expect(
      ruleLimitWords(
        rules,
        projectWith(book(rule('boom', 'explosion', [{ step: 'stop_explosion' }]))),
      ),
    ).toEqual([PAPER_WORDS.explosionLimit]);
    // Left out on the server, turned off, or no rules at all: nothing to say.
    expect(ruleLimitWords([paperRule('craft', 'left_out')], all)).toEqual([]);
    expect(
      ruleLimitWords(rules, projectWith(book(rule('craft', 'player_crafted', [], false)))),
    ).toEqual([]);
    expect(ruleLimitWords(rules, null)).toEqual([]);
    expect(ruleLimitWords([], all)).toEqual([]);
  });
});

describe('the card without Paper', () => {
  it('shows a Minecraft without Paper the plain reason and no button', async () => {
    if (noPaperTarget === undefined) return;
    openDialog(async () => previewOf(GAME_FILES, noPaperTarget));
    await card();
    // A release without Paper names the version to move back to (ADR 0149 D5).
    expect(screen.getByTestId('paper-card-no-paper').textContent).toBe(
      `Minecraft ${noPaperTarget.mcVersion} does not have Paper server plugins yet: move your mod back to Minecraft ${paperTarget.mcVersion} with File, Move to another Minecraft version… to make one.`,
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
  it('names the first rule left out when the plugin can still be made', () => {
    expect(paperPill(RULES, projectWith())).toBe(
      'Works on Paper servers, but one rule is left out: When a player uses any mob: play an animation.',
    );
    const two: PaperPluginPreview = {
      ...RULES,
      check: {
        ...RULES.check,
        rules: [...RULES.check.rules, { ...paperRule('late', 'left_out'), needs: 'It needs it.' }],
      },
    };
    expect(paperPill(two, projectWith())).toBe(
      'Works on Paper servers, but 2 rules are left out. The first: When a player uses any mob: play an animation.',
    );
    // Every rule running keeps the plain line.
    const fine: PaperPluginPreview = {
      ...RULES,
      check: { ...RULES.check, rules: RULES.check.rules.filter((one) => one.route !== 'left_out') },
    };
    expect(paperPill(fine, projectWith())).toBe('Works on Paper servers.');
  });

  it('is "Works on Paper servers." or the first reason it does not', () => {
    expect(paperPill(GAME, projectWith())).toBe('Works on Paper servers.');
    expect(paperPill(REFUSED, projectWith(block))).toBe(
      'Ruby block needs MSM’s Fabric mod, so it cannot go into a Paper plugin.',
    );
    if (noPaperTarget !== undefined) {
      expect(paperPill(previewOf(GAME_FILES, noPaperTarget), null)).toContain(
        `move your mod back to Minecraft ${paperTarget.mcVersion}`,
      );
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
      'export.paper.rule-needs-mod',
      'export.paper.rules-run',
      'export.paper.rhino-missing',
      'export.paper.resource-pack-apart',
      'export.paper.plain-argument',
      'export.paper.runtime-missing',
    ]) {
      const words = PLAIN_PROBLEMS[code]?.words('Ruby block');
      expect(words, code).toBeTruthy();
    }
  });
});

describe('a refused script in the card’s words (ADR 0144 A8)', () => {
  const script: Element = {
    formatVersion: 1,
    id: 'arena:greeter' as ResourceLocation,
    kind: 'msm:script',
    data: {},
    meta: {},
  } as unknown as Element;
  const refusal = (uses: string) => ({
    severity: 'error' as const,
    code: 'export.paper.fabric-only',
    elementId: script.id,
    message: `The script arena:greeter uses ${uses}, which needs MSM's Fabric mod. Take that out of the script to export for Paper, or export the Fabric mod jar.`,
  });

  it('keeps the name the script uses, and names the script by its name', () => {
    const words = refusalWords(refusal('Entity.setVariant'), projectWith(script));
    expect(words).toBe(
      'The script Greeter uses Entity.setVariant, which needs MSM’s Fabric mod. Take that out of the script to make a Paper plugin.',
    );
  });

  it('says a script it asks for in plain words, with no id', () => {
    const words = refusalWords(refusal('the script arena:helper'), projectWith(script));
    expect(words).toBe(
      'The script Greeter uses another script, which needs MSM’s Fabric mod. Take that out of the script to make a Paper plugin.',
    );
    expect(words).not.toContain('arena:');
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
