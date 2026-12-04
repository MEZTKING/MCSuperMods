/**
 * Command blocks in Try it (B744, ADR 0132 K29, GL22): data kept per position by `setblock`,
 * `fill`, `clone` and `place template`; impulse blocks on a rising edge; repeating blocks every
 * tick after the tick function; chains along each block's facing; the conditional reading the
 * block behind; the game rules; and what What happened and the chip are told.
 */
import { describe, expect, it } from 'vitest';
import {
  type BlockPos,
  type CatalogueTarget,
  LocalWorldSource,
  POWER_TOOL,
  type WorldEvent,
} from '../../src/index.js';
import { FAKE_TARGET } from '../blocks/helpers.js';

const TARGET = {
  ...FAKE_TARGET,
  folders: {
    ...FAKE_TARGET.folders,
    data: { tags: 'tags', function: 'function', loot_table: 'loot_table' },
  },
} as unknown as CatalogueTarget;

const FACINGS = ['north', 'east', 'south', 'west', 'up', 'down'];

/** The game's block state files of the three blocks (the catalogue reads their properties). */
function blockstates(): Map<string, string> {
  const variants: Record<string, { model: string }> = {};
  for (const conditional of ['false', 'true']) {
    for (const facing of FACINGS) {
      variants[`conditional=${conditional},facing=${facing}`] = { model: 'block/command_block' };
    }
  }
  const text = JSON.stringify({ variants });
  return new Map([
    ['minecraft:command_block', text],
    ['minecraft:chain_command_block', text],
    ['minecraft:repeating_command_block', text],
    ['minecraft:redstone_block', JSON.stringify({ variants: { '': { model: 'x' } } })],
    ['minecraft:chest', JSON.stringify({ variants: { 'facing=north': { model: 'x' } } })],
  ]);
}

function area(extra: Record<string, string> = {}, templateData?: Map<string, unknown>) {
  const files = new Map<string, string>(Object.entries(extra));
  const source = new LocalWorldSource({
    files,
    target: TARGET,
    vanillaBlockstates: blockstates(),
    seed: 1,
    logLimit: 100_000,
    ...(templateData === undefined ? {} : { templateData }),
  });
  const events: WorldEvent[] = [];
  source.subscribe((event) => events.push(event));
  const chat = (line: string) => source.chat(line);
  const score = (holder: string) => source.functions.state.score(holder, 'n');
  chat('/scoreboard objectives add n dummy');
  return { source, events, chat, score };
}

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const ticks = (source: LocalWorldSource, count: number) => {
  for (let i = 0; i < count; i += 1) source.tick();
};

describe('command block data', () => {
  it('is kept per position by setblock with SNBT, with the game fields beside it', () => {
    const { source, chat } = area();
    chat('/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"say hi"}');
    const data = source.world.blockEntity(at(5, 1, 5));
    expect(data?.Command).toBe('say hi');
    expect(data?.id).toBe('minecraft:command_block');
    expect(data?.SuccessCount).toBe(0);
    expect(chat('/data get block 5 1 5 Command').answer).toEqual([
      '5, 1, 5 has the following block data: say hi',
    ]);
    // A change of block drops it; a change of properties keeps it.
    chat('/setblock 5 1 5 minecraft:command_block[facing=west]');
    expect(source.world.blockEntity(at(5, 1, 5))?.Command).toBe('say hi');
    chat('/setblock 5 1 5 minecraft:stone');
    expect(source.world.blockEntity(at(5, 1, 5))).toBeUndefined();
  });

  it('is written by fill and copied by clone', () => {
    const { source, chat } = area();
    chat('/fill 1 1 1 3 1 1 minecraft:chain_command_block{Command:"say x",auto:1b}');
    for (const x of [1, 2, 3]) expect(source.world.blockEntity(at(x, 1, 1))?.Command).toBe('say x');
    chat('/clone 1 1 1 3 1 1 1 1 4');
    expect(source.world.blockEntity(at(2, 1, 4))?.auto).toBe(1);
    // The copies are their own.
    chat('/data merge block 2 1 4 {Command:"say y"}');
    expect(source.world.blockEntity(at(2, 1, 1))?.Command).toBe('say x');
  });

  it('comes with a placed template, and an always-active impulse block in it runs', () => {
    const template = {
      size: [1, 1, 1],
      palette: ['minecraft:command_block[facing=up]'],
      blocks: [[0, 0, 0, 0]],
      block_entities: [
        { pos: [0, 0, 0], nbt: '{Command:"scoreboard players add #t n 1",auto:1b}' },
      ],
    };
    const { source, chat, score } = area({}, new Map([['fx:box', template]]));
    source.games.setProject({ elements: [], templates: new Map([['fx:box', template as never]]) });
    expect(chat('/place template fx:box 8 1 8').result).toBe('ran');
    expect(source.world.blockEntity(at(8, 1, 8))?.Command).toBe('scoreboard players add #t n 1');
    ticks(source, 3);
    expect(score('#t')).toBe(1);
  });
});

describe('impulse blocks', () => {
  it('run once on a rising edge of the Power tool, in the next tick', () => {
    const { source, chat, score } = area();
    chat('/setblock 5 1 5 minecraft:command_block{Command:"scoreboard players add #t n 1"}');
    ticks(source, 2);
    expect(score('#t')).toBeUndefined();
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    expect(score('#t')).toBeUndefined();
    source.tick();
    expect(score('#t')).toBe(1);
    ticks(source, 5);
    expect(score('#t')).toBe(1);
    // Off and on again: another run.
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    source.tick();
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect(score('#t')).toBe(2);
  });

  it('run when a redstone block is placed beside them', () => {
    const { source, chat, score } = area();
    chat('/setblock 5 1 5 minecraft:command_block{Command:"scoreboard players add #t n 1"}');
    source.tick();
    chat('/setblock 6 1 5 minecraft:redstone_block');
    ticks(source, 3);
    expect(score('#t')).toBe(1);
    expect(source.world.blockEntity(at(5, 1, 5))?.powered).toBe(1);
    chat('/setblock 6 1 5 air');
    source.tick();
    expect(source.world.blockEntity(at(5, 1, 5))?.powered).toBe(0);
  });

  it('with auto:1b run once when set, and say each run with its block', () => {
    const { source, chat, score, events } = area();
    chat(
      '/setblock 5 1 5 minecraft:command_block{Command:"scoreboard players add #t n 1",auto:1b}',
    );
    ticks(source, 4);
    expect(score('#t')).toBe(1);
    const runs = source.trace.filter((entry) => entry.action === 'command_block');
    expect(runs).toHaveLength(1);
    expect(runs[0]?.pos).toEqual(at(5, 1, 5));
    expect(runs[0]?.text).toBe(
      'The impulse command block at 5, 1, 5 ran /scoreboard players add #t n 1 (it worked).',
    );
    const status = source.commandBlockAt(at(5, 1, 5));
    expect(status?.kind).toBe('impulse');
    expect(status?.last).toEqual({ tick: 1, ran: true, success: true });
    // It lit up (a green dust above it).
    expect(
      events.some((event) => event.type === 'effect' && event.effect.id === 'minecraft:dust'),
    ).toBe(true);
    // A command block is not a prop "for looks only".
    expect(source.lines.some((line) => line.text.startsWith('Impulse Command Block is a'))).toBe(
      false,
    );
  });
});

describe('repeating blocks', () => {
  it('run every tick after the tick function', () => {
    const { source, chat, score } = area({
      'data/minecraft/tags/function/tick.json': JSON.stringify({ values: ['fx:tick'] }),
      'data/fx/function/tick.mcfunction': 'scoreboard players add #t n 1\n',
    });
    chat(
      '/setblock 5 1 5 minecraft:repeating_command_block{Command:"execute store result score #seen n run scoreboard players get #t n",auto:1b}',
    );
    ticks(source, 10);
    // Ran in the same tick as the tick function, after it.
    expect(score('#seen')).toBe(score('#t'));
    expect(score('#t')).toBe(10);
  });

  it('stop when their power goes and are said once a second while they keep running', () => {
    const { source, chat, score } = area();
    chat(
      '/setblock 5 1 5 minecraft:repeating_command_block{Command:"scoreboard players add #t n 1"}',
    );
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 40);
    expect(score('#t')).toBe(40);
    // The block tick it scheduled last tick still runs once, as in the game.
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 5);
    expect(score('#t')).toBe(41);
    const said = source.trace.filter((entry) => entry.action === 'command_block');
    expect(said.length).toBeGreaterThanOrEqual(2);
    expect(said.length).toBeLessThanOrEqual(4);
  });
});

describe('chains', () => {
  it('follow each block facing, turning where a block faces another way', () => {
    const { source, chat, score } = area();
    chat(
      '/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"scoreboard players set #a n 1"}',
    );
    chat(
      '/setblock 6 1 5 minecraft:chain_command_block[facing=south]{Command:"scoreboard players set #b n 1",auto:1b}',
    );
    chat(
      '/setblock 6 1 6 minecraft:chain_command_block[facing=south]{Command:"scoreboard players set #c n 1",auto:1b}',
    );
    // Not in front of anything: never runs.
    chat(
      '/setblock 7 1 5 minecraft:chain_command_block[facing=east]{Command:"scoreboard players set #d n 1",auto:1b}',
    );
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect([score('#a'), score('#b'), score('#c'), score('#d')]).toEqual([1, 1, 1, undefined]);
  });

  it('skip a chain block with auto:0b that has no power of its own, and go on past it', () => {
    const { source, chat, score } = area();
    chat(
      '/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"scoreboard players set #a n 1"}',
    );
    chat(
      '/setblock 6 1 5 minecraft:chain_command_block[facing=east]{Command:"scoreboard players set #b n 1"}',
    );
    chat(
      '/setblock 7 1 5 minecraft:chain_command_block[facing=east]{Command:"scoreboard players set #c n 1",auto:1b}',
    );
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect([score('#a'), score('#b'), score('#c')]).toEqual([1, undefined, 1]);
    // Powered, it runs with the next run of the chain.
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(6, 1, 5) });
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    source.tick();
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect(score('#b')).toBe(1);
  });

  it('read the block behind a conditional block, not the one that ran before it', () => {
    const { source, chat, score } = area();
    // A head that fails, and a conditional block in front of it (behind it is the head).
    chat(
      '/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"scoreboard players get #none n"}',
    );
    chat(
      '/setblock 6 1 5 minecraft:chain_command_block[facing=east,conditional=true]{Command:"scoreboard players set #b n 1",auto:1b}',
    );
    // The chain turns south at a block that fails too.
    chat(
      '/setblock 7 1 5 minecraft:chain_command_block[facing=south]{Command:"scoreboard players get #none n",auto:1b}',
    );
    // This conditional block faces east, so behind it is 6 1 6 (a block whose last run
    // succeeded), not 7 1 5, which ran before it and failed: it runs.
    chat('/setblock 6 1 6 minecraft:command_block{SuccessCount:1}');
    chat(
      '/setblock 7 1 6 minecraft:chain_command_block[facing=east,conditional=true]{Command:"scoreboard players set #c n 1",auto:1b}',
    );
    // Behind this one is 7 1 6, which succeeded.
    chat(
      '/setblock 8 1 6 minecraft:chain_command_block[facing=east,conditional=true]{Command:"scoreboard players set #d n 1",auto:1b}',
    );
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect([score('#b'), score('#c'), score('#d')]).toEqual([undefined, 1, 1]);
    expect(source.world.blockEntity(at(6, 1, 5))?.SuccessCount).toBe(0);
    expect(source.commandBlockAt(at(6, 1, 5))?.last?.ran).toBe(false);
    expect(
      source.trace.some((entry) =>
        entry.text.startsWith('The chain command block at 6, 1, 5 was skipped'),
      ),
    ).toBe(true);
    // Once the head succeeds, the conditional block in front of it runs.
    chat('/scoreboard players set #none n 3');
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    source.tick();
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect(score('#b')).toBe(1);
  });

  it('stop after max_command_sequence_length steps, with the game warning', () => {
    const { source, chat, score } = area();
    chat('/gamerule max_command_sequence_length 1');
    chat(
      '/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"scoreboard players set #a n 1"}',
    );
    chat(
      '/fill 6 1 5 8 1 5 minecraft:chain_command_block[facing=east]{Command:"scoreboard players add #b n 1",auto:1b}',
    );
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect(score('#b')).toBe(1);
    expect(source.lines.map((line) => line.text)).toContain(
      'Command Block chain tried to execute more than 1 steps!',
    );
    // The rule is obeyed, so the preview does not say it is only kept.
    expect(
      source.lines.some((line) => line.text.includes('max_command_sequence_length does')),
    ).toBe(false);
  });

  it('stop at a loop: a block runs at most once a tick', () => {
    const { source, chat, score } = area();
    chat(
      '/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"scoreboard players set #a n 1"}',
    );
    chat(
      '/setblock 6 1 5 minecraft:chain_command_block[facing=south]{Command:"scoreboard players add #b n 1",auto:1b}',
    );
    chat(
      '/setblock 6 1 6 minecraft:chain_command_block[facing=west]{Command:"scoreboard players add #b n 1",auto:1b}',
    );
    chat(
      '/setblock 5 1 6 minecraft:chain_command_block[facing=north]{Command:"scoreboard players add #b n 1",auto:1b}',
    );
    // 5 1 6 faces north into the impulse block, which is no chain block: the walk ends there.
    source.act({ type: 'tool', tool: POWER_TOOL, pos: at(5, 1, 5) });
    ticks(source, 2);
    expect(score('#b')).toBe(3);
  });
});

describe('the command block game rules', () => {
  it('command_blocks_work false runs nothing and leaves SuccessCount at 0', () => {
    const { source, chat, score } = area();
    chat('/gamerule command_blocks_work false');
    chat(
      '/setblock 5 1 5 minecraft:command_block{Command:"scoreboard players set #a n 1",auto:1b}',
    );
    ticks(source, 3);
    expect(score('#a')).toBeUndefined();
    expect(source.world.blockEntity(at(5, 1, 5))?.SuccessCount).toBe(0);
    expect(
      source.trace.some((entry) =>
        entry.text.includes('ran nothing: command blocks are turned off'),
      ),
    ).toBe(true);
  });

  it('keeps its default on a target whose rule list does not have it', () => {
    const target = {
      ...TARGET,
      gameRules: { vanillaNames: ['keep_inventory', 'command_blocks_work'] },
    } as unknown as CatalogueTarget;
    const source = new LocalWorldSource({
      files: new Map(),
      target,
      vanillaBlockstates: blockstates(),
      logLimit: 100_000,
    });
    source.chat('/scoreboard objectives add n dummy');
    expect(source.chat('/gamerule max_command_sequence_length 1').result).toBe('error');
    source.chat('/setblock 5 1 5 minecraft:command_block[facing=east]{Command:"say a",auto:1b}');
    source.chat(
      '/fill 6 1 5 7 1 5 minecraft:chain_command_block[facing=east]{Command:"scoreboard players add #b n 1",auto:1b}',
    );
    ticks(source, 3);
    expect(source.functions.state.score('#b', 'n')).toBe(2);
  });
});

describe('things games summon', () => {
  it('draws interactions and displays, and keeps who hit and used an interaction', () => {
    const { source, chat } = area();
    chat(
      '/summon minecraft:interaction 10 1 10 {width:1.0f,height:2.0f,response:1b,Tags:["catch"]}',
    );
    chat('/summon minecraft:block_display 12 1 10 {block_state:{id:"minecraft:oak_leaves"}}');
    chat('/summon minecraft:marker 14 1 10');
    const views = source.things;
    expect(views.map((one) => one.type)).toEqual([
      'minecraft:interaction',
      'minecraft:block_display',
    ]);
    // `summon` centres whole x and z on the block, as the game does.
    expect(views[0]?.box).toEqual([10, 1, 10, 11, 3, 11]);
    expect(views[1]?.block?.name).toBe('minecraft:oak_leaves');
    const id = views[0]?.id as number;
    source.act({ type: 'hit', entity: id });
    expect(
      chat('/execute as @e[tag=catch] on attacker run scoreboard players set @s n 7').result,
    ).toBe('ran');
    expect(source.functions.state.score('Player', 'n')).toBe(7);
    source.act({ type: 'interact', entity: id });
    expect(chat('/execute if entity @e[tag=catch,nbt={interaction:{}}]').result).toBe('ran');
    // Only the kinds it does not draw are said as not drawn.
    expect(source.lines.some((line) => line.text.startsWith('how Marker'))).toBe(false);
  });

  it('lets a falling block fall and land as its block, or vanish with CancelDrop', () => {
    const { source, chat } = area();
    chat(
      '/summon minecraft:falling_block 4.5 6 4.5 {BlockState:{id:"minecraft:redstone_block"},Time:1}',
    );
    chat(
      '/summon minecraft:falling_block 6.5 6 4.5 {BlockState:{id:"minecraft:redstone_block"},Time:1,CancelDrop:1b}',
    );
    ticks(source, 40);
    expect(source.things).toHaveLength(0);
    expect(source.world.get(at(4, 0, 4))?.name).toBe('minecraft:redstone_block');
    expect(source.world.get(at(6, 0, 4))).toBeNull();
  });
});

describe('containers', () => {
  it('roll a loot table set by data merge block when first opened', () => {
    const { source, chat } = area({
      'data/fx/loot_table/bread.json': JSON.stringify({
        pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:bread' }] }],
      }),
    });
    chat('/setblock 3 0 3 minecraft:chest');
    expect(chat('/data merge block 3 0 3 {LootTable:"fx:bread"}').result).toBe('ran');
    source.act({
      type: 'use',
      pos: at(3, 0, 3),
      face: 'up',
      hit: { x: 0.5, y: 1, z: 0.5 },
    });
    const data = source.world.blockEntity(at(3, 0, 3));
    expect(data?.LootTable).toBeUndefined();
    expect(data?.Items).toEqual([{ Slot: 0, id: 'minecraft:bread', count: 1 }]);
    expect(source.lines.map((line) => line.text)).toContain('Chest holds 1 Bread.');
  });
});
