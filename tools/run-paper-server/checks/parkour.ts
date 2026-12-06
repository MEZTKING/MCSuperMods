/**
 * Parkour on Paper (B790): `parkourCheckpointsGoInOrderAndTheBestTimeIsKept` and the tick time
 * reading that replaces `parkourTickCost`, replayed by stand-in players and console commands (see
 * `round.ts`). Ben's `/trigger` is typed by his client, as a player who is not an operator.
 */
import {
  type Batch,
  begin,
  ENDING,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Player,
  type Ref,
  type Round,
  runTest,
  tickTime,
  WAITING,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const PARKOUR = new Game('msm_sample_parkour', 'parkour');

const CP1 = [-15.5, 101, -0.5];
const CP2 = [0.5, 103, -0.5];
const CP3 = [16.5, 105, -0.5];
const FINISH = [8.5, 109, 4.5];

/** The player's spawn point (`getRespawnConfig().respawnData().pos()`), `x y z`, or `none`. */
function spawnOf(b: Batch, player: string): Ref<string> {
  return b.ask(
    `data get entity ${player} respawn.pos`,
    /has the following entity data: |^Found no elements/,
    (a) => {
      if (a === undefined) return '?';
      const ints = [...a.matchAll(/-?\d+/g)].map((m) => m[0]);
      return a.startsWith('Found no') ? 'none' : ints.slice(-3).join(' ');
    },
  );
}

/** The finish line as the game says it: `m:ss.cc` from a time in ticks. */
export function finishLine(name: string, ticks: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${name} finished in ${Math.floor(ticks / 1200)}:${two(Math.floor(ticks / 20) % 60)}.${two((ticks % 20) * 5)}.`;
}

function near(pos: readonly number[], expected: readonly number[]): boolean {
  return pos.length === 3 && pos.every((v, i) => Math.abs(v - (expected[i] ?? Number.NaN)) < 0.01);
}

async function round(r: Round): Promise<void> {
  const game = PARKOUR;
  const cp = `${game.namespace}.msm_cp`;
  const clock = `${game.namespace}.msm_clock`;
  const best = `${game.namespace}.parkour.best`;
  await gameLoads(r, game);
  const players = await r.standIns('pk', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const cpIs = (p: Player, n: number) => async () => {
    const b = r.batch();
    const s = b.score(p.name, cp);
    await b.send();
    return s.value === n;
  };
  const isNear = (p: Player, at: readonly number[]) => async () => {
    const b = r.batch();
    const pos = b.pos(p.name);
    await b.send();
    return near(pos.value, at);
  };
  const tp = (p: Player, at: readonly number[]) => r.act(`tp ${p.name} ${at.join(' ')}`);
  const ending = async () => (await r.state(game)) === ENDING;
  let first = 0;
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          pos: b.pos(p.name),
          cp: b.score(p.name, cp),
          spawn: spawnOf(b, p.name),
          back: b.items(p.name, 'minecraft:carrot_on_a_stick'),
        }));
        b.silent(`tp ${amy.name} ${CP3.join(' ')}`);
        r.tick = await b.send();
        for (const x of read) {
          r.check(near(x.pos.value, CP1), `${x.p.name} at the start: ${x.pos.value.join(' ')}`);
          r.equal(x.cp.value, 1, `${x.p.name}'s checkpoint at the start`);
          r.equal(x.spawn.value, '-16 101 -1', `${x.p.name}'s spawn point at the start`);
          r.equal(x.back.value, 1, `${x.p.name}'s back item`);
        }
        r.mark('a round starts with its players', 'both at checkpoint 1');
      }
      await r.waitTicks(3);
      {
        const b = r.batch();
        const s = b.score(amy.name, cp);
        b.silent(`tp ${amy.name} ${CP2.join(' ')}`);
        r.tick = await b.send();
        r.equal(s.value, 1, "amy's checkpoint after skipping to the third");
      }
      await r.within(5, 'amy at checkpoint 2', cpIs(amy, 2));
      {
        const b = r.batch();
        const spawn = spawnOf(b, amy.name);
        b.silent(`tp ${ben.name} -10.5 92 0.5`);
        r.tick = await b.send();
        r.equal(spawn.value, '0 103 -1', "amy's spawn point at checkpoint 2");
      }
      await r.within(5, 'ben back at checkpoint 1 from the fall box', isNear(ben, CP1));
      await tp(ben, CP2);
      await r.within(5, 'ben at checkpoint 2', cpIs(ben, 2));
      await tp(ben, [5.5, 103, -0.5]);
      {
        const typed = await r.playerCommand(ben, `trigger ${game.namespace}.msm_back`);
        r.check(!typed.refused, `ben's /trigger was refused: ${JSON.stringify(typed.lines)}`);
      }
      await r.within(5, 'ben back at checkpoint 2 by /trigger', isNear(ben, CP2));
      await r.die(amy.name, 'minecraft:generic');
      await r.player(() => amy.bot.respawn());
      await r.within(10, 'amy back at checkpoint 2 after dying', async () => {
        const b = r.batch();
        const h = b.data(`entity ${amy.name} Health`);
        const pos = b.pos(amy.name);
        await b.send();
        return (
          Number.parseFloat(h.value ?? '0') > 0 &&
          pos.value.map((v) => Math.floor(v)).join(' ') === '0 103 -1'
        );
      });
      await tp(amy, CP3);
      await r.within(5, 'amy at checkpoint 3', cpIs(amy, 3));
      {
        const b = r.batch();
        const spawn = spawnOf(b, amy.name);
        b.silent(`tp ${amy.name} ${FINISH.join(' ')}`);
        r.tick = await b.send();
        r.equal(spawn.value, '16 105 -1', "amy's spawn point at checkpoint 3");
      }
      await r.within(10, "the round ending at amy's finish", ending);
      {
        const b = r.batch();
        const time = b.score(amy.name, best);
        const amyWon = b.has(amy.name, game.tag('winner'));
        const benWon = b.has(ben.name, game.tag('winner'));
        r.tick = await b.send();
        r.check(time.value !== undefined && time.value < 0, `amy has no best time: ${time.value}`);
        first = -(time.value as number);
        r.check(
          await r.hears(amy, finishLine('pk_amy', first)),
          `no finish line for ${first} ticks: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.check(amyWon.value === true, 'amy did not win');
        r.check(benWon.value === false, 'ben won without finishing');
        r.mark('the win condition ends it', `amy finished in ${first} ticks`);
      }
      await r.untilState(game, WAITING, 140);
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      await r.within(1200, 'a slower second run', async () => {
        const b = r.batch();
        const ticks = b.score(amy.name, clock);
        await b.send();
        return ticks.value !== undefined && ticks.value >= first + 40;
      });
      await tp(amy, CP2);
      await r.within(5, 'amy at checkpoint 2 again', cpIs(amy, 2));
      await tp(amy, CP3);
      await r.within(5, 'amy at checkpoint 3 again', cpIs(amy, 3));
      await tp(amy, FINISH);
      await r.within(10, 'the second round ending', ending);
      {
        const b = r.batch();
        const time = b.score(amy.name, best);
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        const lines = (await r.chatOf(amy)).filter((line) =>
          line.startsWith('pk_amy finished in '),
        );
        r.check(lines.length === 2, `not two finish lines: ${JSON.stringify(amy.bot.chat)}`);
        r.equal(time.value, -first, "amy's best time after a slower run");
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function parkour(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'parkourCheckpointsGoInOrderAndTheBestTimeIsKept', MILESTONES, round);
  await tickTime(ctx, rows, 'parkourTickCost', PARKOUR, 'pkc', undefined);
  return rows;
}
