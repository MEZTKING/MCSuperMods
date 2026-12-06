/**
 * A game's Paper settings (ADR 0134 D5, D10; B785, `lowering/game/paper.ts`): the file
 * `msm/<ns>/paper/<path>.json` written only when a setting is on, its shape pinned by a golden
 * (`fixtures/paper/arena.json`, `UPDATE_GOLDENS=1` rewrites it), the play area's corners copied by
 * the expander, the data pack's files unchanged, and the validator's three codes.
 */
import { readFile, writeFile } from 'node:fs/promises';
import type { Element, Json, OutputFile, Problem, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  checkPaper,
  gameKind,
  hasPaperSettings,
  PAPER_PROBLEM_CODES,
  PAPER_SETTINGS_FORMAT,
  paperAreaExpander,
  paperAreaPatches,
  paperValidator,
  readPaperSettings,
} from '../../../src/index';
import { element } from '../../pieces-support';

const [bundle] = builtInTargets;
if (bundle === undefined) throw new Error('no built-in target');
const { target } = bundle;

const UPDATE = process.env.UPDATE_GOLDENS === '1';
const GOLDEN = new URL('../../fixtures/paper/arena.json', import.meta.url);

type JsonRecord = { [key: string]: Json };

/** A game with every mechanic a Paper setting reads, every setting off. */
const ARENA: JsonRecord = {
  type: 'custom',
  name: 'Arena',
  players: { min: 2, max: 8 },
  round: {
    kind: 'rounds',
    start: 'command',
    countdown: 5,
    play_area: 'demo:arena',
    win: [{ type: 'last_standing', by: 'players' }],
    after: 'lobby',
  },
  lobby: { spawn: [0, 100, 0], teams: 'auto' },
  mechanics: [
    {
      type: 'hearts',
      start: 10,
      most: 20,
      per_kill: 1,
      at_zero: 'kept_out',
      kept_out_seconds: 3600,
      withdraw: false,
    },
    {
      type: 'floor',
      area: 'demo:floor',
      block: 'minecraft:snow_block',
      tool: 'minecraft:diamond_shovel',
      drops: false,
      from: [-5, 60, -5],
      to: [5, 60, 5],
    },
    {
      type: 'mines',
      mines: [
        {
          name: 'Coal pit',
          area: 'demo:pit',
          blocks: [{ block: 'minecraft:coal_ore', weight: 1 }],
          refill_seconds: 300,
          exit: [20, 70, 20],
          from: [30, 50, 30],
          to: [20, 40, 20],
        },
      ],
    },
    {
      type: 'team_base',
      bases: [{ team: 'demo:red', bed: [40, 64, 0], spawn: [42, 64, 0] }],
      respawn_seconds: 5,
    },
    {
      type: 'plots',
      origin: [100, 64, 100],
      size: 8,
      height: 16,
      count: 2,
      per_row: 2,
      gap: 2,
      rewall_seconds: 5,
      move_back: true,
      reset_between_rounds: true,
    },
    {
      type: 'shop',
      shops: [
        {
          name: 'Smith',
          at: [1, 64, 1],
          way: 'trader',
          offers: [
            {
              cost: { item: 'minecraft:iron_ingot', count: 4 },
              gives: { item: 'minecraft:iron_sword', count: 1 },
            },
          ],
        },
        {
          name: 'Red stall',
          at: [2, 64, 2],
          way: 'menu',
          team: 'demo:red',
          offers: [
            {
              cost: { item: 'minecraft:gold_ingot', count: 2 },
              cost_b: { item: 'minecraft:iron_ingot', count: 1 },
              gives: {
                item: 'minecraft:golden_apple',
                count: 1,
                components: { 'minecraft:rarity': 'epic' },
              },
            },
          ],
        },
      ],
    },
    {
      type: 'kit_choice',
      kits: [
        { kit: 'demo:sword_kit', icon: 'minecraft:iron_sword' },
        { kit: 'demo:bow_kit', name: 'Archer', icon: 'minecraft:bow' },
      ],
      when: 'lobby',
      default_kit: 'demo:sword_kit',
      choose_seconds: 15,
    },
  ],
};

/** {@link ARENA} with every Paper setting on (the trader shop's chest menu left off). */
function arenaOn(extra: JsonRecord = {}): JsonRecord {
  const data = structuredClone(ARENA);
  data.on_paper = {
    protect_blocks: true,
    no_death_screen: true,
    fresh_world: true,
    play_from: [-20, 60, -20],
    play_to: [20, 90, 20],
    ...extra,
  };
  const mechanics = data.mechanics as JsonRecord[];
  for (const mechanic of mechanics) {
    if (mechanic.type === 'hearts') mechanic.on_paper = { real_time_ban: true };
    if (mechanic.type === 'kit_choice') mechanic.on_paper = { chest_menu: true };
    if (mechanic.type === 'shop') {
      const shops = mechanic.shops as JsonRecord[];
      (shops[1] as JsonRecord).on_paper = { chest_menu: true };
    }
  }
  return data;
}

const lower = (data: Json): OutputFile[] =>
  gameKind.lower(element('msm:game', 'demo:arena/main', data), target) as OutputFile[];

const paperOf = (files: readonly OutputFile[]): OutputFile[] =>
  files.filter((file) => file.path.startsWith('msm/'));

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
};

/** The pack files as text, by path (the Paper file left out). */
const packFiles = (files: readonly OutputFile[]): Map<string, string> =>
  new Map(
    files
      .filter((file) => file.layer !== 'msm')
      .map((file) => [
        `${file.layer} ${file.path} ${file.merge ?? ''}`,
        file.contents instanceof Uint8Array
          ? new TextDecoder().decode(file.contents)
          : JSON.stringify(sorted(file.contents)),
      ]),
  );

describe('the Paper settings file (ADR 0134 D10)', () => {
  it('is not written with every setting off, absent or false', () => {
    expect(paperOf(lower(ARENA))).toEqual([]);
    const allFalse = structuredClone(ARENA);
    allFalse.on_paper = { protect_blocks: false, no_death_screen: false, fresh_world: false };
    expect(paperOf(lower(allFalse))).toEqual([]);
    expect(hasPaperSettings(readPaperSettings(allFalse))).toBe(false);
  });

  it('leaves every data pack file as it was', () => {
    const off = lower(ARENA);
    const on = lower(arenaOn());
    expect(packFiles(on)).toEqual(packFiles(off));
    expect(on.length).toBe(off.length + 1);
  });

  it('is one msm layer file at msm/<ns>/paper/<path>.json, pinned by its golden', async () => {
    const [file, ...rest] = paperOf(lower(arenaOn()));
    expect(rest).toEqual([]);
    expect(file).toMatchObject({ path: 'msm/demo/paper/arena/main.json', layer: 'msm' });
    expect(file?.schema).toBeUndefined();
    expect((file?.contents as JsonRecord | undefined)?.format).toBe(PAPER_SETTINGS_FORMAT);
    const text = `${JSON.stringify(sorted(file?.contents), null, 2)}\n`;
    if (UPDATE) await writeFile(GOLDEN, text);
    expect(text).toBe(await readFile(GOLDEN, 'utf8'));
  });

  it('names functions, hook tags, tags and scores the data pack has', () => {
    const files = lower(arenaOn());
    const text = files
      .filter((file) => file.language === 'mcfunction')
      .map((file) => new TextDecoder().decode(file.contents as Uint8Array))
      .join('\n');
    const paper = paperOf(files)[0]?.contents as JsonRecord;
    const ban = paper.real_time_ban as JsonRecord;
    const fn = (id: string, folder: 'function' | 'tags/function'): string => {
      const [ns, path] = id.replace(/^#/, '').split(':') as [string, string];
      return folder === 'function'
        ? `data/${ns}/function/${path}.mcfunction`
        : `data/${ns}/tags/function/${path}.json`;
    };
    const paths = new Set(files.map((file) => file.path));
    expect(paths.has(fn(ban.back as string, 'function'))).toBe(true);
    for (const hook of Object.values((paper.round as JsonRecord).hooks as JsonRecord)) {
      expect(paths.has(fn(hook as string, 'tags/function')), String(hook)).toBe(true);
    }
    expect(text).toContain(`tag @s add ${ban.tag as string}`);
    expect(text).toContain(`scoreboard objectives add ${ban.until as string} dummy`);
    for (const name of Object.values((paper.round as JsonRecord).tags as JsonRecord)) {
      expect(text, String(name)).toContain(String(name));
    }
    const [shop, kits] = paper.chest_menus as JsonRecord[];
    expect(text).toContain(`scoreboard objectives add ${shop?.trigger as string} trigger`);
    expect(text).toContain(`scoreboard objectives add ${kits?.trigger as string} trigger`);
    expect(text).toContain(`scoreboard objectives add ${kits?.kept as string} dummy`);
    expect(text).toContain(`set ${String((shop?.offers as JsonRecord[] | undefined)?.[0]?.value)}`);
  });

  it('writes each section only when its setting is on', () => {
    const only = (data: JsonRecord): string[] =>
      Object.keys(paperOf(lower(data))[0]?.contents as JsonRecord).sort();
    const base = ['dimension', 'format', 'game', 'lobby', 'name', 'round'];
    const one = (onPaper: JsonRecord): JsonRecord => ({
      ...structuredClone(ARENA),
      on_paper: onPaper,
    });
    expect(only(one({ no_death_screen: true }))).toEqual([...base, 'no_death_screen'].sort());
    expect(only(one({ fresh_world: true }))).toEqual([...base, 'fresh_world'].sort());
    expect(only(one({ protect_blocks: true }))).toEqual([...base, 'protect_blocks'].sort());
    const ban = structuredClone(ARENA);
    (ban.mechanics as JsonRecord[])[0] = {
      ...((ban.mechanics as JsonRecord[])[0] as JsonRecord),
      on_paper: { real_time_ban: true },
    };
    expect(only(ban)).toEqual([...base, 'real_time_ban'].sort());
  });

  it('reads every setting', () => {
    expect(readPaperSettings(arenaOn())).toEqual({
      protectBlocks: true,
      noDeathScreen: true,
      freshWorld: true,
      realTimeBan: true,
      chestMenuShops: [1],
      chestMenuKits: true,
    });
  });
});

describe('the play area expander', () => {
  const area = element('msm:area', 'demo:arena', { from: [10, 60, 10], to: [-10, 80, -10] });
  const game = (onPaper: Json | undefined): Element =>
    element('msm:game', 'demo:arena/main', {
      ...structuredClone(ARENA),
      ...(onPaper === undefined ? {} : { on_paper: onPaper }),
    });

  it('is listed by the plugin', () => {
    expect(plugin.contributes.projectExpanders).toContain(paperAreaExpander);
  });

  it('copies the play area only for a game whose blocks Paper protects', () => {
    expect(paperAreaPatches([game(undefined), area])).toEqual([]);
    expect(paperAreaPatches([game({ no_death_screen: true }), area])).toEqual([]);
    expect(
      paperAreaPatches([
        game({ protect_blocks: true, play_from: [0, 0, 0], play_to: [1, 1, 1] }),
        area,
      ]),
    ).toEqual([]);
    expect(paperAreaPatches([game({ protect_blocks: true })])).toEqual([]);
    const origin = { elementId: 'demo:arena/main', pointer: '/round/play_area' };
    expect(paperAreaPatches([game({ protect_blocks: true }), area])).toEqual([
      {
        elementId: 'demo:arena/main',
        path: ['on_paper', 'play_from'],
        value: [10, 60, 10],
        origin,
      },
      {
        elementId: 'demo:arena/main',
        path: ['on_paper', 'play_to'],
        value: [-10, 80, -10],
        origin,
      },
    ]);
  });
});

describe('the Paper settings validator', () => {
  const validate = (data: JsonRecord): Problem[] =>
    paperValidator.validate({
      elements: [element('msm:game', 'demo:g', data)],
      target,
      registry: {},
    } as unknown as ValidationInput) as Problem[];
  const codes = (data: JsonRecord): string[] => validate(data).map((problem) => problem.code);

  it('is listed by the plugin, with its own codes', () => {
    expect(plugin.contributes.validators).toContain(paperValidator);
    expect(PAPER_PROBLEM_CODES).toEqual([
      'games.paper.fresh-world',
      'games.paper.real-time-ban',
      'games.paper.chest-menu-trader',
    ]);
  });

  it('is quiet with no setting on and with every allowed one', () => {
    expect(codes(ARENA)).toEqual([]);
    expect(codes(arenaOn())).toEqual([]);
  });

  it('refuses a fresh world with own islands, kept changes or behind a main lobby', () => {
    const islands = arenaOn();
    (islands.mechanics as JsonRecord[]).push({ type: 'own_islands' });
    expect(codes(islands)).toEqual(['games.paper.fresh-world']);
    expect(codes({ ...arenaOn(), keeps: ['border'] })).toEqual(['games.paper.fresh-world']);
    expect(codes({ ...arenaOn(), behind: 'demo:main_lobby' })).toEqual(['games.paper.fresh-world']);
    expect(codes({ ...arenaOn({ fresh_world: false }), keeps: ['border'] })).toEqual([]);
    const [problem] = validate({ ...arenaOn(), keeps: ['border'] });
    expect(problem).toMatchObject({ severity: 'error', path: '/on_paper/fresh_world' });
    expect(problem?.message).toMatch(/keeps nothing/);
  });

  it('refuses a real time ban unless players are kept out', () => {
    const spectate = arenaOn();
    (spectate.mechanics as JsonRecord[])[0] = {
      ...((spectate.mechanics as JsonRecord[])[0] as JsonRecord),
      at_zero: 'spectate',
    };
    const [problem, ...rest] = validate(spectate);
    expect(rest).toEqual([]);
    expect(problem).toMatchObject({
      code: 'games.paper.real-time-ban',
      path: '/mechanics/0/on_paper/real_time_ban',
    });
    expect(problem?.message).toMatch(/Kept out for a time/);
  });

  it('refuses a chest menu on a trader', () => {
    const trader = arenaOn();
    const shop = (trader.mechanics as JsonRecord[]).find(
      (one) => one.type === 'shop',
    ) as JsonRecord;
    ((shop.shops as JsonRecord[])[0] as JsonRecord).on_paper = { chest_menu: true };
    const [problem, ...rest] = checkPaper(element('msm:game', 'demo:g', trader));
    expect(rest).toEqual([]);
    expect(problem).toMatchObject({
      code: 'games.paper.chest-menu-trader',
      path: '/mechanics/5/shops/0/on_paper/chest_menu',
    });
    expect(problem?.message).toContain('"Smith"');
  });
});
