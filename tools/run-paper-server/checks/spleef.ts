/**
 * Spleef on Paper (B790): `spleefABrokenFloorDropsAPlayerOutAndTheLastOneWins` and the tick time
 * reading that replaces `spleefTickCost`, replayed by stand-in players and console commands (see
 * `round.ts`).
 */
import {
  begin,
  ENDING,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Round,
  runTest,
  tickTime,
  WAITING,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const SPLEEF = new Game('msm_sample_spleef', 'spleef');

const FLOOR_Y = 100;
const OLD_HOLE = [0, FLOOR_Y, 0];
const BALCONY = [0.5, 103, -15.5];

function same(pos: readonly number[], expected: readonly number[]): boolean {
  return JSON.stringify(pos) === JSON.stringify(expected);
}

async function round(r: Round): Promise<void> {
  const game = SPLEEF;
  await gameLoads(r, game);
  const players = await r.join(['sp_amy', 'sp_ben'], (i) => [4.5 + 2 * i, 100, 4.5]);
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  let hole: number[] = [];
  await handingBack(
    r,
    game,
    async () => {
      await r.within(40, 'both players on the balcony', async () => {
        const b = r.batch();
        const ps = players.map((p) => b.pos(p.name));
        await b.send();
        return ps.every((p) => same(p.value, BALCONY));
      });
      {
        const b = r.batch();
        const snow = b.test(`block ${OLD_HOLE.join(' ')} minecraft:snow_block`);
        const modes = players.map((p) => b.mode(p.name));
        b.silent(`setblock ${OLD_HOLE.join(' ')} minecraft:air`);
        r.tick = await b.send();
        r.check(snow.value === true, 'the floor placed at the first join');
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} on the balcony`);
      }
      await r.untilState(game, PLAYING, 200);
      {
        const b = r.batch();
        const snow = b.test(`block ${OLD_HOLE.join(' ')} minecraft:snow_block`);
        const drops = b.rule('block_drops');
        const read = players.map((p) => ({
          p,
          in: b.has(p.name, game.tag('in')),
          pos: b.pos(p.name),
        }));
        r.tick = await b.send();
        r.check(snow.value === true, "the floor rebuilt at the round's start");
        r.equal(drops.value, 0, 'block drops during the round');
        for (const x of read) {
          r.check(x.in.value === true, `${x.p.name} is not in the round`);
          const [px, py, pz] = x.pos.value;
          r.check(
            px !== undefined &&
              py !== undefined &&
              pz !== undefined &&
              Math.abs(py - (FLOOR_Y + 1)) < 0.01 &&
              Math.abs(px) <= 12 &&
              Math.abs(pz) <= 12,
            `${x.p.name} was not spread over the floor: ${x.pos.value.join(' ')}`,
          );
        }
        r.mark('a round starts with its players', 'both spread over the rebuilt floor');
      }
      await r.within(5, 'both players given the shovel', async () => {
        const b = r.batch();
        const n = players.map((p) => b.items(p.name, 'minecraft:diamond_shovel'));
        await b.send();
        return n.every((x) => x.value === 1);
      });
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        const benAt = b.pos(ben.name);
        await b.send();
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} on the floor`);
        const [bx = 0, , bz = 0] = benAt.value;
        hole = [Math.floor(bx), FLOOR_Y, Math.floor(bz)];
        const side = (hole[0] as number) <= 0 ? 2 : -2;
        await r.act(
          `tp sp_amy ${(hole[0] as number) + side + 0.5} ${FLOOR_Y + 1} ${(hole[2] as number) + 0.5}`,
        );
      }
      {
        // The shovel breaks only snow: not a stone block beside Amy on the floor.
        const [hx = 0, hy = 0, hz = 0] = hole;
        const stone = [hx + (hx <= 0 ? 1 : -1), hy + 1, hz];
        amy.bot.standOnGround();
        await r.act(`setblock ${stone.join(' ')} minecraft:stone`);
        await amy.bot.waitForAck(amy.bot.startBreaking(stone));
        const b = r.batch();
        const stays = b.test(`block ${stone.join(' ')} minecraft:stone`);
        b.silent(`setblock ${stone.join(' ')} minecraft:air`);
        const snow = b.test(`block ${hole.join(' ')} minecraft:snow_block`);
        await b.send();
        r.check(stays.value === true, "the stone after the shovel's click");
        r.check(snow.value === true, 'the snow under ben');
        await amy.bot.waitForAck(amy.bot.startBreaking(hole));
        const b2 = r.batch();
        const gone = b2.test(`block ${hole.join(' ')} minecraft:air`);
        r.tick = await b2.send();
        r.check(gone.value === true, 'the snow under ben after one click');
      }
      await r.waitTicks(2);
      {
        const [hx = 0, , hz = 0] = hole;
        const b = r.batch();
        const balls = r.itemsNear(b, hx + 0.5, FLOOR_Y, hz + 0.5, 3, 'minecraft:snowball');
        const blocks = r.itemsNear(b, hx + 0.5, FLOOR_Y, hz + 0.5, 3, 'minecraft:snow_block');
        b.silent(`tp sp_ben ${hx + 0.5} ${FLOOR_Y - 3} ${hz + 0.5}`);
        r.tick = await b.send();
        r.equal((balls.value ?? -1) + (blocks.value ?? -1), 0, 'drops from the broken snow');
      }
      await r.within(5, 'ben out after falling', async () => {
        const b = r.batch();
        const out = b.has(ben.name, game.tag('out'));
        await b.send();
        return out.value === true;
      });
      await r.waitTicks(1);
      {
        const b = r.batch();
        const mode = b.mode(ben.name);
        const state = b.score(game.holder('state'), game.objective);
        const amyWon = b.has(amy.name, game.tag('winner'));
        const benWon = b.has(ben.name, game.tag('winner'));
        r.tick = await b.send();
        r.equal(mode.value, 'spectator', 'ben after falling out');
        r.check(
          await r.hears(amy, 'sp_ben fell out.'),
          `no line for the fall: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.equal(state.value, ENDING, 'the round with one player up');
        r.check(amyWon.value === true, 'amy did not win');
        r.check(benWon.value === false, 'ben won');
        r.check(
          await r.hears(amy, 'sp_amy won the round of Spleef!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.mark('the win condition ends it', 'amy the last one up');
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const read = players.map((p) => ({ p, pos: b.pos(p.name), mode: b.mode(p.name) }));
        const drops = b.rule('block_drops');
        const air = b.test(`block ${hole.join(' ')} minecraft:air`);
        r.tick = await b.send();
        for (const x of read) {
          r.check(
            same(x.pos.value, BALCONY),
            `${x.p.name} back on the balcony: ${x.pos.value.join(' ')}`,
          );
          r.equal(x.mode.value, 'adventure', `${x.p.name} back on the balcony`);
        }
        r.equal(drops.value, 1, 'block drops after the round');
        r.check(air.value === true, 'the hole before the next round');
      }
      await r.untilState(game, PLAYING, 200);
      {
        const b = r.batch();
        const snow = b.test(`block ${hole.join(' ')} minecraft:snow_block`);
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        r.check(snow.value === true, "the hole after the next round's start");
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function spleef(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'spleefABrokenFloorDropsAPlayerOutAndTheLastOneWins', MILESTONES, round);
  await tickTime(ctx, rows, 'spleefTickCost', SPLEEF, 'spc', undefined);
  return rows;
}
