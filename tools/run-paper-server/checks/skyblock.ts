/**
 * Skyblock on Paper (B790): `skyblockAnIslandEachOnTheGridAndTheSameIslandAfterLeavingAndJoining`
 * and the tick time reading that replaces `skyblockTickCost` (started by `start`), replayed by
 * stand-in players and console commands (see `round.ts`), in the fixture's own world type.
 */
import {
  type Batch,
  begin,
  ENDLESS_MILESTONES,
  endless,
  Game,
  gameLoads,
  handingBackFrom,
  type Player,
  type Ref,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const SKYBLOCK = new Game('msm_sample_skyblock', 'sky_survival/game');

/** Where the n-th island's spawn is (from 1): ten in a row, 1000 blocks apart, the spawn at 5 67 3 of each. */
export function islandSpawn(n: number): number[] {
  const i = n - 1;
  return [(i % 10) * 1000 + 5.5, 67, Math.floor(i / 10) * 1000 + 3.5];
}

/** Whether a block of an island is under `spawn` (within two blocks across and seven down): one probe a block. */
function placedNear(b: Batch, spawn: readonly number[]): Ref<boolean> {
  const [sx, sy, sz] = spawn.map(Math.floor) as [number, number, number];
  const probes: Ref<boolean | undefined>[] = [];
  for (let x = sx - 2; x <= sx + 2; x++)
    for (let y = sy - 7; y <= sy - 1; y++)
      for (let z = sz - 2; z <= sz + 2; z++)
        probes.push(b.test(`block ${x} ${y} ${z} #minecraft:air`));
  const ref: Ref<boolean> = { value: false };
  b.after(() => {
    ref.value = probes.some((p) => p.value === false);
  });
  return ref;
}

function distance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== 3 || b.length !== 3) return Number.POSITIVE_INFINITY;
  return Math.hypot(...a.map((v, i) => v - (b[i] as number)));
}

/**
 * Amy and Ben join and get islands 1 and 2 of the grid, each sent to their own and told its
 * number. Ben leaves and Cat joins: Cat gets island 3, the next free place. Ben comes back: no
 * new island is placed for him, his island is still 2, `/trigger <ns>.msm_home` takes him to it,
 * and after a death he respawns on it.
 */
async function round(r: Round): Promise<void> {
  const game = SKYBLOCK;
  const island = `${game.namespace}.msm_island`;
  await gameLoads(r, game);
  const islandsBefore = await r.holder(game, 'islands');
  // Read before anyone joins: the game starts at the first join.
  const before = await r.worldShape();
  const players = await r.standIns('sk', 'amy', 'ben');
  r.tick = await r.now();
  await r.loadArena();
  // The islands another run placed (the tick time reading's sixteen): the next ones follow them.
  const base = islandsBefore ?? 0;
  let ben = players[1] as Player;
  const scoreOf = async (p: Player) => {
    const b = r.batch();
    const s = b.score(p.name, island);
    await b.send();
    return s.value;
  };
  const posOf = async (p: Player) => {
    const b = r.batch();
    const pos = b.pos(p.name);
    await b.send();
    return pos.value;
  };
  await handingBackFrom(r, before, async () => {
    await r.untilJoined(game);
    await r.playing(game);
    await r.within(40, 'both given islands', async () => {
      const b = r.batch();
      const got = players.map((p) => b.score(p.name, island));
      await b.send();
      return got.every((x) => x.value !== undefined);
    });
    {
      const b = r.batch();
      const read = players.map((p) => ({ p, n: b.score(p.name, island), pos: b.pos(p.name) }));
      await b.send();
      const dealt = read.map((x) => x.n.value ?? -1).sort((a, c) => a - c);
      r.equal(dealt, [base + 1, base + 2], 'the islands dealt');
      const b2 = r.batch();
      const placed = read.map((x) => placedNear(b2, islandSpawn(x.n.value as number)));
      await b2.send();
      for (const [i, x] of read.entries()) {
        const n = x.n.value as number;
        const spawn = islandSpawn(n);
        r.check(
          distance(x.pos.value, spawn) < 0.5,
          `${x.p.name} not on island ${n}: ${x.pos.value.join(' ')}`,
        );
        r.check(placed[i]?.value === true, `island ${n} not placed under its spawn`);
        r.check(
          await r.hears(x.p, `${x.p.name}, this is your island: island ${n}.`),
          `no line for island ${n}: ${JSON.stringify(x.p.bot.chat)}`,
        );
      }
      r.mark('a round starts with its players', `islands ${dealt.join(' and ')}`);
      const benIsland = read[1]?.n.value as number;
      await r.act(r.setHolder(game, 'ben', benIsland));
    }
    await r.leave(ben);
    const [cat] = await r.join(['sk_cat'], () => [4.5, 101, 4.5]);
    const catP = cat as Player;
    await r.within(40, 'cat given an island', async () => (await scoreOf(catP)) !== undefined);
    {
      const three = base + 3;
      const n = await scoreOf(catP);
      const pos = await posOf(catP);
      r.equal(n, three, "cat's island, the next free place");
      r.check(
        distance(pos, islandSpawn(three)) < 0.5,
        `cat not on island ${three}: ${pos.join(' ')}`,
      );
    }
    // Ben comes back where the Java test makes him (his first join has run: nothing sends him on).
    [ben] = (await r.join(['sk_ben'])) as [Player];
    await r.act(`tp ${ben.name} 4.5 101 4.5`);
    await r.waitTicks(10);
    let home: number[] = [];
    {
      const b = r.batch();
      const n = b.score(game.holder('ben'), game.objective);
      const benIsland = b.score(ben.name, island);
      const islands = b.score(game.holder('islands'), game.objective);
      r.tick = await b.send();
      r.equal(benIsland.value, n.value, "ben's island after coming back");
      r.equal(islands.value, base + 3, 'islands placed (none more for ben)');
      home = islandSpawn(n.value ?? -1);
      const go = await r.playerCommand(ben, `trigger ${game.namespace}.msm_home`);
      r.check(!go.refused, `ben could not go home: ${JSON.stringify(go.lines)}`);
    }
    await r.within(
      10,
      'ben back on his island',
      async () => distance(await posOf(ben), home) < 0.5,
    );
    r.check(
      await r.hears(ben, 'You are back on your island.'),
      `no line for going home: ${JSON.stringify(ben.bot.chat)}`,
    );
    await r.act(`kill ${ben.name}`);
    await r.within(5, 'ben dead', async () => {
      const b = r.batch();
      const health = b.data(`entity ${ben.name} Health`);
      await b.send();
      return Number.parseFloat(health.value ?? '1') <= 0;
    });
    ben.bot.respawn();
    r.tick = await r.now();
    await r.within(10, 'ben respawned on his island', async () => {
      const b = r.batch();
      const health = b.data(`entity ${ben.name} Health`);
      const pos = b.pos(ben.name);
      await b.send();
      return Number.parseFloat(health.value ?? '0') > 0 && distance(pos.value, home) < 1.5;
    });
    await r.act(`function ${game.fn('stop')}`);
    endless(r, 'stopped by `stop`');
    await r.leaveAll();
  });
}

export async function skyblock(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'skyblockAnIslandEachOnTheGridAndTheSameIslandAfterLeavingAndJoining',
    ENDLESS_MILESTONES,
    round,
  );
  await tickTime(
    ctx,
    rows,
    'skyblockTickCost',
    SKYBLOCK,
    'skc',
    `function ${SKYBLOCK.fn('start')}`,
  );
  return rows;
}
