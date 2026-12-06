/**
 * One block on Paper (B790): `oneBlockTheMagicBlockComesBackAndItsPhasesTurn` and the tick time
 * reading that replaces `oneBlockTickCost` (started by `start`), replayed by stand-in players
 * and console commands (see `round.ts`), in the fixture's own world type.
 */
import {
  begin,
  ENDLESS_MILESTONES,
  endless,
  Game,
  gameLoads,
  handingBackFrom,
  PLAYING,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const ONE_BLOCK = new Game('msm_sample_one_block', 'one_block/game');

/** The magic block of the fixture's One block. */
const BLOCK = [0, 64, 0];
const PLAINS = [
  'minecraft:grass_block',
  'minecraft:dirt',
  'minecraft:oak_log',
  'minecraft:oak_leaves',
  'minecraft:melon',
  'minecraft:chest',
];
const UNDERGROUND = [
  'minecraft:stone',
  'minecraft:coal_ore',
  'minecraft:iron_ore',
  'minecraft:copper_ore',
  'minecraft:gold_ore',
  'minecraft:redstone_ore',
  'minecraft:lapis_ore',
  'minecraft:chest',
];

/**
 * One player, playing from the first join. Amy stands on the magic block and breaks it in
 * survival by hand: within a tick a new block of the first phase (Plains) takes its place and
 * the break is counted. With the phase's hundredth break next, the block broken once more brings
 * the second phase (Underground), said in chat, and a block of its own list.
 */
async function round(r: Round): Promise<void> {
  const game = ONE_BLOCK;
  const objective = `${game.namespace}.msm_one_block`;
  await gameLoads(r, game);
  // Read before anyone joins: the game starts at the first join.
  const before = await r.worldShape();
  const [amy] = await r.standIns('ob', 'amy');
  if (amy === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const holder = async (name: string) => {
    const b = r.batch();
    const s = b.score(`#one_block.magic_block.${name}`, objective);
    await b.send();
    return s.value;
  };
  await handingBackFrom(r, before, async () => {
    await r.untilJoined(game);
    await r.playing(game);
    await r.untilState(game, PLAYING, 40);
    await r.within(20, 'the magic block', async () => {
      const b = r.batch();
      const air = b.test(`block ${BLOCK.join(' ')} #minecraft:air`);
      await b.send();
      return air.value === false;
    });
    let breaks = -1;
    {
      const b = r.batch();
      const mode = b.mode(amy.name);
      b.silent(`setblock ${BLOCK.join(' ')} minecraft:dirt`);
      b.silent(`tp ${amy.name} 0.5 65 0.5`);
      const counted = b.score('#one_block.magic_block.breaks', objective);
      r.tick = await b.send();
      r.equal(mode.value, 'survival', 'amy in the game');
      breaks = counted.value ?? -1;
      r.mark('a round starts with its players', 'amy in survival on the magic block');
    }
    await r.mine(amy, BLOCK, 30);
    await r.within(
      5,
      'a new block after the break',
      async () => ((await holder('breaks')) ?? -1) === breaks + 1,
    );
    {
      const b = r.batch();
      const now = b.blockOf(BLOCK, [...new Set([...PLAINS, ...UNDERGROUND])]);
      b.silent(`scoreboard players set #one_block.magic_block.breaks ${objective} 99`);
      b.silent(`setblock ${BLOCK.join(' ')} minecraft:air`);
      r.tick = await b.send();
      r.check(PLAINS.includes(now.value), `the new block is not of the Plains: ${now.value}`);
    }
    await r.within(5, 'the second phase', async () => (await holder('phase')) === 1);
    {
      const b = r.batch();
      const now = b.blockOf(BLOCK, [...new Set([...PLAINS, ...UNDERGROUND])]);
      b.silent(`function ${game.fn('stop')}`);
      r.tick = await b.send();
      r.check(
        UNDERGROUND.includes(now.value),
        `the new block is not of the Underground: ${now.value}`,
      );
      r.check(
        await r.hears(amy, 'Underground'),
        `no line for the second phase: ${JSON.stringify(amy.bot.chat)}`,
      );
      endless(r, 'stopped by `stop`');
    }
    await r.leaveAll();
  });
}

export async function oneBlock(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'oneBlockTheMagicBlockComesBackAndItsPhasesTurn',
    ENDLESS_MILESTONES,
    round,
  );
  await tickTime(
    ctx,
    rows,
    'oneBlockTickCost',
    ONE_BLOCK,
    'obc',
    `function ${ONE_BLOCK.fn('start')}`,
  );
  return rows;
}
