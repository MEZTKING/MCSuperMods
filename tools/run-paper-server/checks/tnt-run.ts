/**
 * TNT run on Paper (B790): `tntRunAStepRemovesTheBlockAndTheFloorsAreRebuilt` and the tick time
 * reading that replaces `tntRunTickCost`, replayed by stand-in players and console commands (see
 * `round.ts`).
 *
 * The step's 6 ticks are measured to the tick: the block is read once a tick, each read with the
 * game time, and the turn to red and the removal each count only when the read before them was
 * on the tick before (no tick unseen in between); otherwise the check fails as not measured.
 */
import {
  begin,
  ENDING,
  Failed,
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

export const TNT_RUN = new Game('msm_sample_tnt_run', 'tnt_run');

const LOBBY = [0.5, 104, -15.5];

function near(pos: readonly number[], expected: readonly number[]): boolean {
  return pos.length === 3 && pos.every((v, i) => Math.abs(v - (expected[i] ?? Number.NaN)) < 0.01);
}

async function round(r: Round): Promise<void> {
  const game = TNT_RUN;
  await gameLoads(r, game);
  const players = await r.standIns('tr', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  let under: number[] = [];
  await handingBack(
    r,
    game,
    async () => {
      await r.within(60, 'both players on the balcony', async () => {
        const b = r.batch();
        const ps = players.map((p) => b.pos(p.name));
        await b.send();
        return ps.every((p) => JSON.stringify(p.value) === JSON.stringify(LOBBY));
      });
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          in: b.has(p.name, game.tag('in')),
          pos: b.pos(p.name),
        }));
        const drops = b.rule('block_drops');
        await b.send();
        for (const x of read) {
          r.check(x.in.value === true, `${x.p.name} is not in the round`);
          const [px = Number.NaN, py = Number.NaN, pz = Number.NaN] = x.pos.value;
          r.check(
            Math.abs(py - 101) < 0.01 && Math.abs(px) <= 12 && Math.abs(pz) <= 12,
            `${x.p.name} is not on the top floor: ${x.pos.value.join(' ')}`,
          );
        }
        r.equal(drops.value, 0, 'block drops during the round');
        r.mark('a round starts with its players', 'both on the top floor');
        // Amy steps onto TNT nobody has stood on, so the red block is seen from the tick it turns.
        const [ax = 0, , az = 0] = read[0]?.pos.value ?? [];
        const [bx = 0, , bz = 0] = read[1]?.pos.value ?? [];
        const from = [Math.floor(ax), 100, Math.floor(az)] as const;
        const benOn = [Math.floor(bx), 100, Math.floor(bz)] as const;
        const candidates: number[][] = [];
        for (let d = 2; d <= 6; d++) {
          candidates.push(
            [from[0] + d, 100, from[2]],
            [from[0] - d, 100, from[2]],
            [from[0], 100, from[2] + d],
            [from[0], 100, from[2] - d],
          );
        }
        const b2 = r.batch();
        const tnt = candidates.map((pos) => b2.test(`block ${pos.join(' ')} minecraft:tnt`));
        await b2.send();
        const i = candidates.findIndex(
          (pos, k) =>
            Math.abs((pos[0] as number) - benOn[0]) + Math.abs((pos[2] as number) - benOn[2]) > 2 &&
            tnt[k]?.value === true,
        );
        r.check(i >= 0, `no fresh TNT near amy at ${from.join(' ')}`);
        under = candidates[i] as number[];
      }
      // Each tick's read of the block: red, gone, or still TNT, from the tick Amy steps on it.
      const reads: { tick: number; block: string }[] = [];
      {
        const b = r.batch();
        b.silent(`tp ${amy.name} ${(under[0] as number) + 0.5} 101 ${(under[2] as number) + 0.5}`);
        const block = b.blockOf(under, ['minecraft:red_wool', 'minecraft:air', 'minecraft:tnt']);
        r.tick = await b.send();
        reads.push({ tick: r.tick, block: block.value });
      }
      const readBlock = async () => {
        const b = r.batch();
        const block = b.blockOf(under, ['minecraft:red_wool', 'minecraft:air', 'minecraft:tnt']);
        const tick = await b.send();
        reads.push({ tick, block: block.value });
        return block.value;
      };
      await r.within(
        5,
        'the block amy stepped on turning red',
        async () => (await readBlock()) === 'minecraft:red_wool',
      );
      await r.within(12, 'the red block gone', async () => (await readBlock()) === 'minecraft:air');
      {
        const turned = reads.findIndex((x) => x.block === 'minecraft:red_wool');
        const gone = reads.findIndex((x) => x.block === 'minecraft:air');
        const redAt = reads[turned]?.tick ?? Number.NaN;
        const goneAt = reads[gone]?.tick ?? Number.NaN;
        const seenBefore = (k: number, at: number) => k > 0 && reads[k - 1]?.tick === at - 1;
        if (!seenBefore(turned, redAt) || !seenBefore(gone, goneAt))
          throw new Failed(
            `the step's ticks not measured to the tick (reads ${reads.map((x) => `${x.tick}:${x.block.replace('minecraft:', '')}`).join(' ')})`,
          );
        r.equal(goneAt - redAt, 6, 'the ticks from the block turning red to the block gone');
        const b = r.batch();
        const below = b.test(
          `block ${under[0]} ${(under[1] as number) - 5} ${under[2]} minecraft:tnt`,
        );
        const benAt = b.pos(ben.name);
        await b.send();
        r.check(below.value === true, "the floor below amy's step");
        await r.act(`tp ${ben.name} ${benAt.value[0]} 85 ${benAt.value[2]}`);
      }
      await r.within(5, 'ben out below the last floor', async () => {
        const b = r.batch();
        const out = b.has(ben.name, game.tag('out'));
        await b.send();
        return out.value === true;
      });
      await r.within(5, 'the round ending', async () => (await r.state(game)) === ENDING);
      {
        const b = r.batch();
        const mode = b.mode(ben.name);
        const won = b.has(amy.name, game.tag('winner'));
        r.tick = await b.send();
        r.equal(mode.value, 'spectator', 'ben after falling out');
        r.check(
          await r.hears(amy, 'tr_ben fell out.'),
          `no line for the fall: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.check(won.value === true, 'amy did not win');
        r.check(
          await r.hears(amy, 'tr_amy won the round of TNT run!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.mark('the win condition ends it', 'ben fell out; amy the last one in');
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const ps = players.map((p) => ({ p, pos: b.pos(p.name) }));
        const drops = b.rule('block_drops');
        const air = b.test(`block ${under.join(' ')} minecraft:air`);
        r.tick = await b.send();
        for (const x of ps)
          r.check(
            near(x.pos.value, LOBBY),
            `${x.p.name} back on the balcony: ${x.pos.value.join(' ')}`,
          );
        r.equal(drops.value, 1, 'block drops after the round');
        r.check(air.value === true, 'the hole before the next round');
      }
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const block = b.blockOf(under, ['minecraft:tnt', 'minecraft:red_wool']);
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        r.check(block.value !== 'other', `the hole after the next round's start: ${block.value}`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function tntRun(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'tntRunAStepRemovesTheBlockAndTheFloorsAreRebuilt', MILESTONES, round);
  await tickTime(ctx, rows, 'tntRunTickCost', TNT_RUN, 'trc', undefined);
  return rows;
}
