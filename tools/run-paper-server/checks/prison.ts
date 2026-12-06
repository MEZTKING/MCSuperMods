/**
 * Prison on Paper (B790): `prisonAMineRefillsAfterMovingPlayersOutSalesAndARankUpOpenTheNextMine`
 * and the tick time reading that replaces `prisonTickCost` (started by `start`), replayed by
 * stand-in players and console commands (see `round.ts`).
 */
import {
  type Batch,
  begin,
  close,
  ENDLESS_MILESTONES,
  endless,
  Game,
  gameLoads,
  handingBackFrom,
  PLAYING,
  type Ref,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const PRISON = new Game('msm_sample_prison', 'prison');

/** Mine A's corners (stone, coal and copper for every rank). */
const MINE_A_FROM = [-17, 101, -2];
const MINE_A_TO = [-10, 105, 5];
/** The exits players are moved to: Mine A's when it fills up again, Mine B's when it is closed to them. */
const EXIT_A = [-12.5, 106, -4.5];
const EXIT_B = [0.5, 106, -4.5];
/** On top of Mine B (the closed mine's box reaches one block above it, B888). */
const ON_MINE_B = [0.5, 106, 1.5];
/** On the sell pad (the area -4 106 9 to 3 108 12). */
const SELL_PAD = [0.5, 106, 10.5];
const MINED = [-14, 105, 1];

/** Whether every block from `from` to `to` is not air (`mineFull`): one probe a block. */
export function mineFull(b: Batch, from: readonly number[], to: readonly number[]): Ref<boolean> {
  const probes: Ref<boolean | undefined>[] = [];
  const [x0, y0, z0] = from as [number, number, number];
  const [x1, y1, z1] = to as [number, number, number];
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        probes.push(b.test(`block ${x} ${y} ${z} #minecraft:air`));
  const ref: Ref<boolean> = { value: false };
  b.after(() => {
    ref.value = probes.every((p) => p.value === false);
  });
  return ref;
}

/**
 * Two players, playing from the first join (an endless game). Ben, at rank A, steps onto Mine B
 * and is moved to its exit and told the rank it needs. Amy mines a stone block of Mine A in
 * survival with the kit's stone pickaxe and picks up the cobblestone. With most of Mine A mined
 * and Amy inside it, the mine fills up again within a second: Amy is moved to its exit first.
 * Amy sells by `/trigger`: 36 coal and her cobblestone bring 145; Ben sells 10 iron ore on the
 * sell pad: 80. Amy's rank-up is refused below 250, then bought; at rank B she may stand on
 * Mine B, where Ben is still moved off.
 */
async function round(r: Round): Promise<void> {
  const game = PRISON;
  const money = `${game.namespace}.prison.money`;
  const rank = `${game.namespace}.msm_rank`;
  await gameLoads(r, game);
  // Read before anyone joins: the game starts at the first join.
  const before = await r.worldShape();
  const players = await r.standIns('pr', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const at = async (name: string, where: readonly number[]) => {
    const b = r.batch();
    const pos = b.pos(name);
    await b.send();
    return close(pos.value, where);
  };
  const scoreOf = async (name: string, objective: string) => {
    const b = r.batch();
    const s = b.score(name, objective);
    await b.send();
    return s.value;
  };
  await handingBackFrom(r, before, async () => {
    await r.untilJoined(game);
    await r.playing(game);
    await r.untilState(game, PLAYING, 40);
    await r.within(20, 'both in the game', async () => {
      const b = r.batch();
      const ins = players.map((p) => b.has(p.name, game.tag('in')));
      await b.send();
      return ins.every((x) => x.value === true);
    });
    {
      const b = r.batch();
      const read = players.map((p) => ({
        p,
        mode: b.mode(p.name),
        rank: b.score(p.name, rank),
        money: b.score(p.name, money),
      }));
      const pick = b.items(amy.name, 'minecraft:stone_pickaxe');
      const full = mineFull(b, MINE_A_FROM, MINE_A_TO);
      b.silent(`tp ${ben.name} ${ON_MINE_B.join(' ')}`);
      r.tick = await b.send();
      for (const x of read) {
        r.equal(x.mode.value, 'survival', `${x.p.name} in the game`);
        r.equal(x.rank.value, 0, `${x.p.name}'s rank at the start`);
        r.equal(x.money.value, 0, `${x.p.name}'s money at the start`);
      }
      r.equal(pick.value, 1, "amy's kit pickaxe");
      r.check(full.value, 'Mine A not filled at the start');
      r.mark('a round starts with its players', 'both in the game at rank A');
    }
    await r.within(5, 'ben moved off the closed Mine B', () => at(ben.name, EXIT_B));
    r.check(
      await r.hears(ben, 'Mine B is for rank B and up: rank up to mine here.'),
      `no line for the closed mine: ${JSON.stringify(ben.bot.chat)}`,
    );
    await r.act(`setblock ${MINED.join(' ')} minecraft:stone`, `tp ${amy.name} -12.5 106 1.5`);
    amy.bot.select(0);
    await r.mine(amy, MINED, 30);
    await r.within(5, "amy's stone mined", async () => {
      const b = r.batch();
      const air = b.test(`block ${MINED.join(' ')} #minecraft:air`);
      await b.send();
      return air.value === true;
    });
    const [mx, my, mz] = MINED as [number, number, number];
    const drop = `@e[type=minecraft:item,x=${mx - 3},y=${my - 3},z=${mz - 3},dx=6,dy=6,dz=6,nbt={Item:{id:"minecraft:cobblestone"}},limit=1]`;
    await r.within(60, 'amy picking up the cobblestone', async () => {
      const b = r.batch();
      b.silent(`execute as ${drop} at @s run tp ${amy.name} ~ ~ ~`);
      const n = b.items(amy.name, 'minecraft:cobblestone');
      await b.send();
      return n.value >= 1;
    });
    let cobble = 0;
    {
      const b = r.batch();
      const n = b.items(amy.name, 'minecraft:cobblestone');
      b.silent('fill -17 103 -2 -10 105 5 minecraft:air');
      b.silent(`tp ${amy.name} -13.5 103 1.5`);
      r.tick = await b.send();
      cobble = n.value;
    }
    await r.within(30, "amy moved out by Mine A's refill", () => at(amy.name, EXIT_A));
    {
      const b = r.batch();
      const full = mineFull(b, MINE_A_FROM, MINE_A_TO);
      b.silent(`give ${amy.name} minecraft:coal 36`);
      r.tick = await b.send();
      r.check(
        await r.hears(amy, 'Mine A has filled up again.'),
        `no line for the refill: ${JSON.stringify(amy.bot.chat)}`,
      );
      r.check(full.value, 'Mine A not full after its refill');
      const sell = await r.playerCommand(amy, `trigger ${game.namespace}.msm_sell`);
      r.check(!sell.refused, `amy could not sell: ${JSON.stringify(sell.lines)}`);
    }
    await r.within(5, "amy's sale", async () => (await scoreOf(amy.name, money)) === 144 + cobble);
    {
      const b = r.batch();
      const coal = b.items(amy.name, 'minecraft:coal');
      b.silent(`give ${ben.name} minecraft:iron_ore 10`);
      b.silent(`tp ${ben.name} ${SELL_PAD.join(' ')}`);
      r.tick = await b.send();
      r.check(
        await r.hears(amy, `Sold for ${144 + cobble}.`),
        `no line for the sale: ${JSON.stringify(amy.bot.chat)}`,
      );
      r.equal(coal.value, 0, "amy's coal after selling");
    }
    await r.within(
      40,
      "ben's sale on the pad",
      async () => (await scoreOf(ben.name, money)) === 80,
    );
    {
      const b = r.batch();
      const ore = b.items(ben.name, 'minecraft:iron_ore');
      r.tick = await b.send();
      r.equal(ore.value, 0, "ben's iron ore after selling");
      await r.playerCommand(amy, `trigger ${game.namespace}.msm_rankup`);
    }
    await r.within(5, "amy's rank-up refused", () =>
      r.hears(amy, 'Rank B costs 250: sell more to rank up.'),
    );
    {
      const b = r.batch();
      const got = b.score(amy.name, rank);
      b.silent(`give ${amy.name} minecraft:coal 27`);
      r.tick = await b.send();
      r.equal(got.value, 0, "amy's rank after a refused rank-up");
      await r.playerCommand(amy, `trigger ${game.namespace}.msm_sell`);
    }
    await r.within(
      5,
      "amy's second sale",
      async () => (await scoreOf(amy.name, money)) === 252 + cobble,
    );
    await r.playerCommand(amy, `trigger ${game.namespace}.msm_rankup`);
    await r.within(5, "amy's rank-up", async () => (await scoreOf(amy.name, rank)) === 1);
    {
      const b = r.batch();
      const left = b.score(amy.name, money);
      const pick = b.items(amy.name, 'minecraft:iron_pickaxe');
      b.silent(`tp ${amy.name} ${ON_MINE_B.join(' ')}`);
      b.silent(`tp ${ben.name} ${(ON_MINE_B[0] as number) + 1} ${ON_MINE_B[1]} ${ON_MINE_B[2]}`);
      r.tick = await b.send();
      r.equal(left.value, 2 + cobble, "amy's money after paying 250");
      r.check(
        await r.hears(ben, 'pr_amy is now rank B.'),
        `no line for the rank-up: ${JSON.stringify(ben.bot.chat)}`,
      );
      r.equal(pick.value, 1, "rank B's kit");
    }
    await r.within(5, 'ben moved off Mine B again', () => at(ben.name, EXIT_B));
    await r.waitTicks(25);
    {
      const b = r.batch();
      const pos = b.pos(amy.name);
      b.silent(`function ${game.fn('stop')}`);
      r.tick = await b.send();
      r.check(
        close(pos.value, ON_MINE_B),
        `amy at rank B was moved off Mine B: ${pos.value.join(' ')}`,
      );
      endless(r, 'stopped by `stop`');
    }
    await r.leaveAll();
  });
}

export async function prison(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'prisonAMineRefillsAfterMovingPlayersOutSalesAndARankUpOpenTheNextMine',
    ENDLESS_MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'prisonTickCost', PRISON, 'prc', `function ${PRISON.fn('start')}`);
  return rows;
}
