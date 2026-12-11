// @vitest-environment happy-dom
/**
 * Home (ADR 0083, ADR 0130): Home's tiles and My things, Things to fix, the one toolbar, the
 * name-only New, the Studio section lists and the one mode (a stored mode dropped).
 */
import type { Element, Problem, Project } from '@msm/core';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BRING_IN_COMMAND,
  BRING_IN_SENTENCE,
  BRING_IN_TILE,
} from '../../src/renderer/src/components/home/bring-in-tile';
import {
  CHANGE_MINECRAFT_COMMAND,
  CHANGE_MINECRAFT_TILE,
} from '../../src/renderer/src/components/home/change-minecraft-tile';
import { Home, type HomeProps } from '../../src/renderer/src/components/home/Home';
import { MakeChooser } from '../../src/renderer/src/components/home/MakeChooser';
import { copyData, copyId, thingCards } from '../../src/renderer/src/components/home/things';
import { MAKE_TILES, shownTiles, TILE_GROUPS } from '../../src/renderer/src/components/home/tiles';
import {
  modFolder,
  modNameError,
  NewModDialog,
} from '../../src/renderer/src/components/NewProjectDialog';
import { ASK_THE_HELPER, ThingsToFix } from '../../src/renderer/src/components/ThingsToFix';
import { Toolbar, type ToolbarProps } from '../../src/renderer/src/components/Toolbar';
import { WelcomeDialog } from '../../src/renderer/src/components/WelcomeDialog';
import { tileEntries } from '../../src/renderer/src/search/sources/tiles';
import { usePreferences } from '../../src/renderer/src/store/preferences';
import { commonSection } from '../../src/renderer/src/studios/plain';

afterEach(() => {
  cleanup();
});

function element(
  id: string,
  kind: string,
  data: Element['data'] = {},
  creator?: { flowId: string; setId: string; values: Record<string, string> },
): Element {
  const meta: Element['meta'] = { createdAt: '2026-01-01T00:00:00.000Z' };
  if (creator !== undefined) meta.creator = { ...creator, generatedId: id };
  return { id: id as Element['id'], kind, formatVersion: 1, data, meta };
}

function project(elements: Element[]): Project {
  return {
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements, assets: [] }],
  } as unknown as Project;
}

const gear = { flowId: 'gear-set', setId: 'set-1', values: { material_name: 'Ruby' } };
const SAMPLE = project([
  element('ruby:ruby_sword', 'msm:item', { display_name: 'Ruby Sword' }, gear),
  element('ruby:ruby_ore', 'msm:block', { display_name: 'Ruby Ore' }, gear),
  element('ruby:item/ruby_sword', 'minecraft:model', {}, gear),
  element('ruby:lamp', 'msm:block', { display_name: 'Lamp' }),
  element('ruby:gate', 'msm:block', { display_name: 'Gate', type: 'portal' }),
  element('ruby:spark', 'msm:entity', {}),
  element('ruby:rules', 'msm:rules', { format: 1, rules: [] }),
  element('ruby:mod', 'msm:mod', {}),
  element('ruby:en_us', 'minecraft:lang', {}),
  element('ruby:block/lamp', 'minecraft:model', {}),
]);

function homeProps(overrides: Partial<HomeProps> = {}): HomeProps {
  return {
    project: SAMPLE,
    tiles: shownTiles({ flowAvailable: () => true, rules: true, ai: true }),
    onTile: vi.fn(),
    cards: thingCards(SAMPLE, { 'gear-set': 'Gear set' }),
    texturesFolder: 'textures',
    onOpenThing: vi.fn(),
    onEditInCreator: vi.fn(),
    onRenameThing: vi.fn(),
    onDuplicateThing: vi.fn(),
    onDeleteThing: vi.fn(),
    onNewProject: vi.fn(),
    onOpenProject: vi.fn(),
    ...overrides,
  };
}

describe('Home tiles', () => {
  it('lists the tiles in order under their headings (ADR 0083 D2, ADR 0086 D8, ADR 0091 D4)', () => {
    expect(MAKE_TILES.map((tile) => `${tile.group}: ${tile.label}`)).toEqual([
      'start: Surprise me',
      'start: Bring in a pack or mod',
      'blocks: Make a block',
      'blocks: Make a chest or machine',
      'blocks: Make an item',
      'blocks: Make a tool or weapon',
      'blocks: Make armour',
      'blocks: Make food',
      'blocks: Make a plant or tree',
      'blocks: Make a recipe',
      'creatures: Make a mob',
      'creatures: Make a pet or animal',
      'creatures: Make a trader',
      'vehicles: Make a vehicle',
      'magic: Make a potion or effect',
      'magic: Make sparkles',
      'magic: Make a magic wand',
      'worlds: Make a world',
      'worlds: Make a portal',
      'worlds: Make a building',
      'worlds: Copy a building',
      'worlds: Convert a world',
      'worlds: Change drops and trades',
      'games: Make a game',
      'looks: Change how Minecraft looks',
      'looks: Change something in Minecraft',
      'looks: Make a painting or pattern',
      'looks: Make a sound or music',
      'looks: Paint a picture',
      'more: Make your mod do something',
      'more: Make things happen',
      'more: Build with the AI helper',
    ]);
    // Tiles keep to the headings' order.
    const order = TILE_GROUPS.map((group) => group.id as string);
    const groups = MAKE_TILES.map((tile) => order.indexOf(tile.group));
    expect(groups).toEqual([...groups].sort((a, b) => a - b));
    expect(new Set(MAKE_TILES.map((tile) => tile.id)).size).toBe(MAKE_TILES.length);
  });

  it('offers Change something in Minecraft under Looks and sounds, found as its palette command (ADR 0150 D12)', () => {
    const shown = shownTiles({ flowAvailable: () => false, rules: false, ai: false });
    expect(shown.map((entry) => entry.tile)).toContain(CHANGE_MINECRAFT_TILE);
    expect(CHANGE_MINECRAFT_TILE.group).toBe('looks');
    expect(CHANGE_MINECRAFT_TILE.sentence).toBe(
      'Pictures, sounds, words, recipes, drops: the game uses yours.',
    );
    expect(MAKE_TILES.some((tile) => tile.label === 'Change a Minecraft texture')).toBe(false);
    const entry = tileEntries({
      flowAvailable: () => false,
      starterAvailable: () => false,
      rules: false,
    }).find((each) => each.id === 'tile:minecraft-texture');
    expect(entry?.title).toBe('Change something in Minecraft');
    expect(entry?.action).toEqual({ type: 'command', command: CHANGE_MINECRAFT_COMMAND });
  });

  it('offers Bring in a pack or mod under Start here, found as its palette command (ADR 0151 D1)', () => {
    const shown = shownTiles({ flowAvailable: () => false, rules: false, ai: false });
    expect(shown.map((entry) => entry.tile)).toContain(BRING_IN_TILE);
    expect(BRING_IN_TILE.group).toBe('start');
    expect(BRING_IN_TILE.action).toEqual({ type: 'bring-in' });
    expect(BRING_IN_TILE.sentence).toBe(
      'Open a data pack, resource pack or mod and change it your way.',
    );
    expect(BRING_IN_SENTENCE).toBe(
      'Open a data pack, resource pack or mod, from your computer, your game or online, and change it your way.',
    );
    const entry = tileEntries({
      flowAvailable: () => false,
      starterAvailable: () => false,
      rules: false,
    }).find((each) => each.id === 'tile:bring-in');
    expect(entry?.title).toBe('Bring in a pack or mod');
    expect(entry?.action).toEqual({ type: 'command', command: BRING_IN_COMMAND });
  });

  it('opens Bring in a pack or mod from its tile', async () => {
    const user = userEvent.setup();
    const onTile = vi.fn();
    render(
      <Tooltip.Provider>
        <Home {...homeProps({ onTile })} />
      </Tooltip.Provider>,
    );
    await user.click(screen.getByTestId('home-tile-bring-in'));
    expect(onTile.mock.calls[0]?.[0].tile).toBe(BRING_IN_TILE);
  });

  it('reaches every Creator flow of the library from some tile', async () => {
    const { default: library } = await import('@msm/plugin-library');
    const reached = new Set(
      MAKE_TILES.flatMap((tile) => (tile.action.type === 'flows' ? tile.action.flowIds : [])),
    );
    // The World designer flow (B924) is reached by Make a world's **Design my own world** (B927),
    // which opens the designer itself rather than the Creator's flow.
    if (MAKE_TILES.some((tile) => tile.action.type === 'flows' && tile.action.designer)) {
      reached.add('world_designer');
    }
    const flows = (library.contributes.projectStarters ?? []).filter(
      (starter) => starter.creator !== undefined,
    );
    for (const flow of flows) expect(reached.has(flow.id), flow.id).toBe(true);
  });

  it('names only library starters that are not flows as starters', async () => {
    const { default: library } = await import('@msm/plugin-library');
    const starters = library.contributes.projectStarters ?? [];
    for (const tile of MAKE_TILES) {
      if (tile.action.type !== 'flows') continue;
      for (const id of tile.action.starterIds ?? []) {
        const starter = starters.find((entry) => entry.id === id);
        expect(starter, id).toBeDefined();
        expect(starter?.creator, id).toBeUndefined();
        expect(starter?.category, id).not.toBe('blank');
      }
    }
  });

  it('shows a starter tile only when its starter is available', () => {
    const without = shownTiles({ flowAvailable: () => true, rules: true, ai: true });
    expect(without.map((entry) => entry.tile.id)).not.toContain('recipe');
    expect(without.find((entry) => entry.tile.id === 'world')?.starterIds).toEqual([]);
    const shown = shownTiles({
      flowAvailable: () => true,
      starterAvailable: (id) => id !== 'recipe_pack',
      rules: true,
      ai: true,
      surprise: false,
    });
    const ids = shown.map((entry) => entry.tile.id);
    expect(ids).toContain('building');
    expect(ids).not.toContain('recipe');
    expect(ids).not.toContain('surprise');
    // Every flow is available here, Skyblock too, so it takes the empty sky's place (B586).
    expect(shown.find((entry) => entry.tile.id === 'world')).toMatchObject({
      flowIds: [
        'world-islands',
        'world-mountains',
        'world-one-biome',
        'world-caves',
        'skyblock',
        'dimension',
      ],
      starterIds: ['custom_biome'],
    });
  });

  it('hides tiles whose flows are all unavailable, and Rules and the AI helper when off', () => {
    const shown = shownTiles({
      flowAvailable: (id) => id !== 'portal' && id !== 'dimension' && id !== 'weapon',
      rules: false,
      ai: false,
    });
    const ids = shown.map((entry) => entry.tile.id);
    expect(ids).not.toContain('portal');
    expect(ids).not.toContain('rules');
    expect(ids).not.toContain('ai');
    expect(ids).toContain('paint');
    expect(shown.find((entry) => entry.tile.id === 'tool')?.flowIds).toEqual([
      'gear-set',
      'enchantment',
    ]);
    expect(ids).toContain('surprise');
  });

  /**
   * The Very easy picks' flows (ADR 0101 D4) not yet in the library; B459 added the last ones,
   * so the check below covers every pick. A tile added before its flow lands names the flow here
   * until then (empty since B481 added the Wandering merchant flow).
   */
  const FLOWS_AWAITING_LIBRARY = new Set<string>([]);

  it('every flow id a tile names is a Creator flow of the library', async () => {
    const { default: library } = await import('@msm/plugin-library');
    const flows = new Set(
      (library.contributes.projectStarters ?? [])
        .filter((starter) => starter.creator !== undefined)
        .map((starter) => starter.id),
    );
    for (const tile of MAKE_TILES) {
      if (tile.action.type !== 'flows') continue;
      for (const id of tile.action.flowIds) {
        if (FLOWS_AWAITING_LIBRARY.has(id) && !flows.has(id)) continue;
        expect(flows.has(id), id).toBe(true);
      }
    }
  });

  it('shows the tiles under their headings with Surprise me first', () => {
    render(<Home {...homeProps()} />);
    const groups = screen.getAllByTestId(/^home-group-/).map((node) => node.dataset.testid);
    expect(groups).toEqual([
      'home-group-start',
      'home-group-blocks',
      'home-group-creatures',
      'home-group-vehicles',
      'home-group-magic',
      'home-group-worlds',
      'home-group-games',
      'home-group-looks',
      'home-group-more',
    ]);
    expect(screen.getAllByTestId(/^home-tile-/)[0]?.dataset.testid).toBe('home-tile-surprise');
  });

  it('offers Surprise me without a mod open', async () => {
    const onSurprise = vi.fn();
    render(<Home {...homeProps({ project: null, onSurprise })} />);
    await userEvent.setup().click(screen.getByTestId('home-surprise'));
    expect(onSurprise).toHaveBeenCalledOnce();
  });

  it('the chooser of a tile with starters picks a flow or a starter', async () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(
      <MakeChooser
        title="Make a world or biome"
        choices={[
          { type: 'flow', id: 'dimension', title: 'Dimension', sentence: 'A world.' },
          { type: 'starter', id: 'custom_biome', title: 'Custom biome', sentence: 'A biome.' },
        ]}
        onPick={onPick}
        onClose={onClose}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByTestId('make-chooser').textContent).toContain('Adds it to your mod');
    await user.click(screen.getByTestId('make-choice-custom_biome'));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'starter', id: 'custom_biome' }),
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('runs the tile the user clicks', async () => {
    const p = homeProps();
    render(<Home {...p} />);
    await userEvent.setup().click(screen.getByTestId('home-tile-block'));
    expect(p.onTile).toHaveBeenCalledWith(
      expect.objectContaining({ tile: expect.objectContaining({ id: 'block' }) }),
    );
  });
});

describe('My things', () => {
  it('has one card per set and per loose thing, and no technical elements', () => {
    const cards = thingCards(SAMPLE, { 'gear-set': 'Gear set' });
    expect(cards.map((card) => [card.key, card.name, card.what])).toEqual([
      ['ruby:gate', 'Gate', 'Portal'],
      ['ruby:lamp', 'Lamp', 'Block'],
      ['set:set-1', 'Ruby', 'Gear set'],
      ['ruby:rules', 'Rules', 'Rules'],
      ['ruby:spark', 'Spark', 'Mob'],
    ]);
    const set = cards.find((card) => card.key === 'set:set-1');
    expect(set?.main.id).toBe('ruby:ruby_ore');
    expect(set?.elements).toHaveLength(3);
    expect(thingCards(null)).toEqual([]);
  });

  it('opens a vehicle set at its vehicle, not at its items', () => {
    const tank = { flowId: 'vehicle-tank', setId: 'set-2', values: { tank_name: 'Battle Tank' } };
    const cards = thingCards(
      project([
        element('ruby:battle_tank_shell', 'msm:item', {}, tank),
        element('ruby:battle_tank', 'msm:vehicle', { display_name: 'Battle Tank' }, tank),
      ]),
      { 'vehicle-tank': 'Tank' },
    );
    expect(cards.map((card) => [card.name, card.what, card.main.id])).toEqual([
      ['Battle Tank', 'Tank', 'ruby:battle_tank'],
    ]);
  });

  it('shows liquids and village jobs, and opens a Village job set at its job', () => {
    const job = { flowId: 'village-job', setId: 'set-3', values: { job_name: 'Tinker' } };
    const cards = thingCards(
      project([
        element('ruby:tinker_workbench', 'msm:block', { display_name: 'Workbench' }, job),
        element('ruby:tinker', 'msm:villager_profession', { display_name: 'Tinker' }, job),
        element('ruby:mint_water', 'msm:fluid', { display_name: 'Mint Water' }),
      ]),
      { 'village-job': 'Village job' },
    );
    expect(cards.map((card) => [card.name, card.what, card.main.id])).toEqual([
      ['Mint Water', 'Liquid', 'ruby:mint_water'],
      ['Tinker', 'Village job', 'ruby:tinker'],
    ]);
  });

  it('opens a card and offers Edit in Creator, Rename, Duplicate and Delete', async () => {
    const p = homeProps();
    render(<Home {...p} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('my-thing-open-ruby:lamp'));
    expect(p.onOpenThing).toHaveBeenCalledWith(expect.objectContaining({ key: 'ruby:lamp' }));

    await user.click(screen.getByTestId('my-thing-menu-set:set-1'));
    await user.click(await screen.findByTestId('my-thing-edit-in-creator'));
    expect(p.onEditInCreator).toHaveBeenCalledWith(expect.objectContaining({ key: 'set:set-1' }));

    await user.click(screen.getByTestId('my-thing-menu-ruby:lamp'));
    expect(screen.queryByTestId('my-thing-edit-in-creator')).toBeNull();
    await user.click(await screen.findByTestId('my-thing-duplicate'));
    expect(p.onDuplicateThing).toHaveBeenCalledWith(expect.objectContaining({ key: 'ruby:lamp' }));
    await user.click(screen.getByTestId('my-thing-menu-ruby:lamp'));
    await user.click(await screen.findByTestId('my-thing-rename'));
    expect(p.onRenameThing).toHaveBeenCalled();
    await user.click(screen.getByTestId('my-thing-menu-ruby:lamp'));
    await user.click(await screen.findByTestId('my-thing-delete'));
    expect(p.onDeleteThing).toHaveBeenCalledWith(expect.objectContaining({ key: 'ruby:lamp' }));
  });

  it('says so when there is nothing yet', () => {
    render(<Home {...homeProps({ project: project([]), cards: [] })} />);
    expect(screen.getByTestId('my-things-empty').textContent).toContain('Nothing here yet');
  });

  it('makes free copy ids and marks the copy’s name', () => {
    expect(copyId(SAMPLE, 'ruby:lamp')).toBe('ruby:lamp_copy');
    const withCopy = project([
      element('ruby:lamp', 'msm:block'),
      element('ruby:lamp_copy', 'msm:block'),
    ]);
    expect(copyId(withCopy, 'ruby:lamp')).toBe('ruby:lamp_copy_2');
    expect(copyData({ display_name: 'Lamp', light: 15 })).toEqual({
      display_name: 'Lamp (copy)',
      light: 15,
    });
  });

  it('without a project offers a new mod, opening one and the recent mods', async () => {
    const p = homeProps({
      project: null,
      recentProjects: [
        { root: '/m/ruby', name: 'Ruby', openedAt: '2026-01-01T00:00:00.000Z', exists: true },
        { root: '/m/gone', name: 'Gone', openedAt: '2026-01-01T00:00:00.000Z', exists: false },
      ],
      onOpenRecent: vi.fn(),
    });
    render(<Home {...p} />);
    const user = userEvent.setup();
    expect(screen.queryByTestId('home-tile-block')).toBeNull();
    await user.click(screen.getByTestId('home-new'));
    expect(p.onNewProject).toHaveBeenCalled();
    await user.click(screen.getByTestId('home-open'));
    expect(p.onOpenProject).toHaveBeenCalled();
    expect(screen.queryByTestId('home-recent-1')).toBeNull();
    await user.click(screen.getByTestId('home-recent-0'));
    expect(p.onOpenRecent).toHaveBeenCalledWith('/m/ruby');
  });

  it('offers Export for Bedrock… in a recent mod’s card menu (ADR 0155 D15)', async () => {
    const p = homeProps({
      project: null,
      recentProjects: [
        { root: '/m/ruby', name: 'Ruby', openedAt: '2026-01-01T00:00:00.000Z', exists: true },
      ],
      onOpenRecent: vi.fn(),
      onExportRecentForBedrock: vi.fn(),
    });
    render(<Home {...p} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'More for Ruby' }));
    const item = await screen.findByTestId('home-recent-bedrock');
    expect(item.textContent).toBe('Export for Bedrock…');
    await user.click(item);
    expect(p.onExportRecentForBedrock).toHaveBeenCalledWith('/m/ruby');
    expect(p.onOpenRecent).not.toHaveBeenCalled();
  });
});

describe('Things to fix', () => {
  const problems: Problem[] = [
    {
      severity: 'error',
      code: 'blocks-items.missing-model',
      message: 'Model ruby:block/lamp is missing.',
      elementId: 'ruby:lamp',
      path: '/model',
    },
    {
      severity: 'error',
      code: 'rules.unknown-step',
      message: 'Unknown step.',
      elementId: 'ruby:rules',
      path: '/rules/0/do/1',
    },
    {
      severity: 'error',
      code: 'scripting.who-knows',
      message: 'The original words.',
      elementId: 'ruby:spark',
    },
    {
      severity: 'warning',
      code: 'blocks-items.fast-tick-trigger',
      message: 'Fast.',
      elementId: 'ruby:lamp',
    },
  ];

  it('shows errors and warnings in plain words with Show me, Fix it and details, in one count (ADR 0143 D20)', async () => {
    const onShow = vi.fn();
    const onFix = vi.fn();
    render(
      <ThingsToFix
        project={SAMPLE}
        problems={[...problems, problems[0] as Problem]}
        onShow={onShow}
        onFix={onFix}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByTestId('things-to-fix').textContent).toContain('Things to fix (4)');
    expect(screen.getByTestId('things-to-fix-0-text').textContent).toBe(
      'Lamp has no shape picture (model) to show. Pick a picture for it.',
    );
    expect(screen.getByTestId('things-to-fix').textContent).not.toContain('ruby:');
    await user.click(screen.getByTestId('things-to-fix-0-show'));
    expect(onShow).toHaveBeenCalledWith(problems[0]);
    expect(screen.queryByTestId('things-to-fix-0-fix')).toBeNull();
    await user.click(screen.getByTestId('things-to-fix-1-fix'));
    expect(onFix).toHaveBeenCalledWith(problems[1], 'remove-step');
    expect(screen.getByTestId('things-to-fix-2-text').textContent).toBe(
      'Something in Spark needs fixing.',
    );
    expect(screen.queryByTestId('things-to-fix-2-message')).toBeNull();
    await user.click(screen.getByTestId('things-to-fix-2-details'));
    expect(screen.getByTestId('things-to-fix-2-message').textContent).toBe('The original words.');
    // A warning is a thing to fix too (ADR 0143 D20): a row of the band, not a folded tip.
    expect(screen.getByTestId('things-to-fix-3')).toBeTruthy();
    expect(screen.queryByTestId('things-to-fix-tips')).toBeNull();
  });

  it('offers Ask the helper on every row, errors and warnings, only with the helper (B689)', async () => {
    const onAsk = vi.fn();
    const first = render(
      <ThingsToFix project={SAMPLE} problems={problems} onShow={vi.fn()} onAsk={onAsk} />,
    );
    const user = userEvent.setup();
    for (const index of [0, 1, 2, 3]) {
      expect(screen.getByTestId(`things-to-fix-${index}-ask`).textContent).toBe(ASK_THE_HELPER);
    }
    await user.click(screen.getByTestId('things-to-fix-1-ask'));
    expect(onAsk).toHaveBeenCalledExactlyOnceWith(problems[1]);
    first.unmount();
    render(<ThingsToFix project={SAMPLE} problems={problems} onShow={vi.fn()} />);
    expect(screen.queryByTestId('things-to-fix-0-ask')).toBeNull();
    expect(screen.queryByText('Ask the helper')).toBeNull();
  });

  it('says when nothing needs fixing', () => {
    render(<ThingsToFix project={SAMPLE} problems={[]} onShow={vi.fn()} />);
    expect(screen.getByTestId('things-to-fix-none').textContent).toBe(
      'Everything is ready to play.',
    );
  });
});

function toolbarProps(overrides: Partial<ToolbarProps> = {}): ToolbarProps {
  return {
    hasProject: true,
    canUndo: true,
    canRedo: false,
    undoLabel: 'Add element',
    redoLabel: undefined,
    saveDisabledReason: null,
    canAddElement: true,
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onSave: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onAddElement: vi.fn(),
    onHome: vi.fn(),
    onShare: vi.fn(),
    shareDisabledReason: null,
    onFirstMod: vi.fn(),
    onAiHelper: vi.fn(),
    ...overrides,
  };
}

function renderToolbar(p: ToolbarProps) {
  return render(
    <Tooltip.Provider>
      <Toolbar {...p} />
    </Tooltip.Provider>,
  );
}

describe('the one toolbar (ADR 0130 D1)', () => {
  it('shows Home, Save, Undo, Share my mod, the AI helper and Help, and no mode switch', async () => {
    const p = toolbarProps();
    renderToolbar(p);
    const user = userEvent.setup();
    for (const shown of ['toolbar-save', 'toolbar-more']) {
      expect(screen.getByTestId(shown), shown).toBeTruthy();
    }
    // New mod and Add from the full list are in More (ADR 0131 D1).
    await user.click(screen.getByTestId('toolbar-more'));
    for (const inMore of ['toolbar-add-element', 'toolbar-new-project']) {
      expect(await screen.findByTestId(inMore), inMore).toBeTruthy();
    }
    await user.keyboard('{Escape}');
    for (const gone of ['toolbar-mode', 'toolbar-mode-row', 'toolbar-very-easy']) {
      expect(screen.queryByTestId(gone), gone).toBeNull();
    }
    await user.click(screen.getByTestId('toolbar-home'));
    expect(p.onHome).toHaveBeenCalled();
    await user.click(screen.getByTestId('toolbar-share'));
    expect(p.onShare).toHaveBeenCalled();
    await user.click(screen.getByTestId('toolbar-undo'));
    expect(p.onUndo).toHaveBeenCalled();
    await user.click(screen.getByTestId('toolbar-help'));
    await user.click(await screen.findByTestId('toolbar-help-first-mod'));
    expect(p.onFirstMod).toHaveBeenCalled();
  });

  it('disables Share my mod while errors block it', () => {
    renderToolbar(toolbarProps({ shareDisabledReason: 'Fix 2 errors first.' }));
    expect((screen.getByTestId('toolbar-share') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('one mode', () => {
  it('drops a stored mode and never writes one', () => {
    usePreferences.getState().toggleCollapsed('demo/x');
    expect(globalThis.localStorage.getItem('msm.preferences.v1')).not.toContain('"mode"');
    expect('mode' in usePreferences.getState()).toBe(false);
  });

  it('asks no mode in the Welcome, and says where More options are', () => {
    render(
      <WelcomeDialog
        hasProject={false}
        onSettings={vi.fn()}
        onNewProject={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('welcome-modes')).toBeNull();
    expect(screen.getByTestId('welcome-steps').textContent).toContain('Start a new mod');
    expect(screen.getByTestId('welcome-more-options').textContent).toContain('More options');
  });

  it('keeps the Rules section and drops the events on every subject Studio list', async () => {
    const lists = await import('../../src/renderer/src/studios/plain');
    for (const list of [
      lists.BLOCK_COMMON_SECTIONS,
      lists.ITEM_COMMON_SECTIONS,
      lists.EFFECT_COMMON_SECTIONS,
      lists.MOB_COMMON_SECTIONS,
    ]) {
      expect(list).toContain('rules-section');
      expect(list).not.toContain('msm-events');
      expect(list).not.toContain('msm-triggers');
    }
  });

  it('keeps sections not on a list out of the main area, and none without one', () => {
    const list = new Set(['block-type']);
    expect(commonSection(list, 'block-type')).toBe(true);
    expect(commonSection(list, 'msm-events')).toBe(false);
    expect(commonSection(null, 'msm-events')).toBe(true);
    expect(commonSection(list, undefined)).toBe(true);
  });
});

describe('New mod (a name only)', () => {
  it('checks the name and builds the folder', () => {
    expect(modNameError('  ')).toBe('Type a name for your mod.');
    expect(modNameError('a/b')).toContain('Leave out');
    expect(modNameError('Ruby mod')).toBeNull();
    expect(modFolder('/home/a/Documents/MCSuperMods', ' Ruby mod ')).toBe(
      '/home/a/Documents/MCSuperMods/Ruby mod',
    );
    expect(modFolder('C:\\Users\\a\\Documents\\MCSuperMods\\', 'Ruby')).toBe(
      'C:\\Users\\a\\Documents\\MCSuperMods\\Ruby',
    );
  });

  it('asks only for a name, can change the folder and creates there', async () => {
    const onCreate = vi.fn(async () => null);
    const onChangeFolder = vi.fn(async () => '/elsewhere');
    render(
      <NewModDialog
        parent="/docs/MCSuperMods"
        onChangeFolder={onChangeFolder}
        onCancel={vi.fn()}
        onCreate={onCreate}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    expect(screen.getByTestId('new-mod-error').textContent).toBe('Type a name for your mod.');
    await user.type(screen.getByTestId('new-mod-name'), 'Ruby mod');
    expect(screen.getByTestId('new-mod-folder').textContent).toContain(
      '/docs/MCSuperMods/Ruby mod',
    );
    await user.click(screen.getByTestId('new-mod-change-folder'));
    await waitFor(() =>
      expect(screen.getByTestId('new-mod-folder').textContent).toContain('/elsewhere/Ruby mod'),
    );
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    expect(onCreate).toHaveBeenCalledWith('/elsewhere/Ruby mod', 'Ruby mod');
  });
});

describe('Studio sections in one mode', () => {
  it('puts the listed sections in the main area and the others under More options', async () => {
    const { Section } = await import('../../src/renderer/src/studios/worldgen/parts');
    const { CommonSectionsContext } = await import('../../src/renderer/src/studios/plain');
    const { RulesSlot } = await import('../../src/renderer/src/studios/RulesSlot');
    const studio = (
      <>
        <Section title="Type" testId="block-type">
          <p>type</p>
        </Section>
        <Section title="Events" testId="msm-events">
          <p>events</p>
        </Section>
        <RulesSlot>
          <p>rules</p>
        </RulesSlot>
      </>
    );
    render(
      <CommonSectionsContext.Provider value={new Set(['block-type'])}>
        {studio}
      </CommonSectionsContext.Provider>,
    );
    expect(screen.getByText('type')).toBeTruthy();
    // The events section shows its title and a More options holding all of it.
    expect(screen.getByTestId('msm-events')).toBeTruthy();
    expect(screen.getByTestId('more-options-msm-events')).toBeTruthy();
    expect(screen.getByTestId('rules-slot').getAttribute('data-first')).toBe('true');
    cleanup();
    render(studio);
    expect(screen.getByText('events')).toBeTruthy();
    expect(screen.queryByTestId('more-options-msm-events')).toBeNull();
  });
});

describe('the search bar (ADR 0124 D10, B667)', () => {
  it('heads Home with and without a mod when given', () => {
    const bar = <button type="button">What do you want to make?</button>;
    const view = render(<Home {...homeProps({ project: null, search: bar })} />);
    expect(screen.getByTestId('home-search').textContent).toBe('What do you want to make?');
    view.unmount();
    render(<Home {...homeProps({ search: bar })} />);
    expect(screen.getByTestId('home-search').textContent).toBe('What do you want to make?');
  });

  it('shows no bar without one', () => {
    render(<Home {...homeProps()} />);
    expect(screen.queryByTestId('home-search')).toBeNull();
  });
});

describe("Home's hero (ADR 0143 D6, B1059)", () => {
  it('has the headline at Display size, three large actions and the stage at its right', () => {
    render(
      <Home
        {...homeProps({ project: null, heroPicture: <span data-testid="the-stage" /> })}
        onSurprise={() => {}}
      />,
    );
    const hero = screen.getByTestId('home-hero');
    expect(hero.querySelector('h1')?.className).toContain('text-3xl');
    for (const id of ['home-new', 'home-open', 'home-surprise']) {
      expect(screen.getByTestId(id).className).toContain('min-h-[40px]');
    }
    // The stage is never hidden: below 1,000 pixels it goes under the words.
    const slot = screen.getByTestId('home-hero-picture');
    expect(slot.contains(screen.getByTestId('the-stage'))).toBe(true);
    expect(slot.className).not.toContain('hidden');
    expect(hero.className).toContain('max-[1000px]:[grid-template-columns:minmax(0,1fr)]');
  });
});
