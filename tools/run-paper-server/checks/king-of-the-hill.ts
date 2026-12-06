/**
 * King of the hill on Paper (B790):
 * `kingOfTheHillTheOnlyTeamOnTheHillScoresAndAContestedHillScoresForNobody` and the tick time
 * reading that replaces `kingOfTheHillTickCost`, replayed by stand-in players and console
 * commands (see `round.ts`).
 */
import { onTeam } from './capture-the-flag.ts';
import {
  begin,
  ENDING,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Player,
  type Round,
  runTest,
  tickTime,
  WAITING,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const KING_OF_THE_HILL = new Game('msm_sample_king_of_the_hill', 'king_of_the_hill');

/** The middle of the fixture's hill (the area -3 101 -3 to 3 104 3). */
const HILL = [0.5, 101, 0.5];

/**
 * Two players, one a team. Red alone on the hill scores a point a second: five points within
 * about five seconds, and blue none. Blue joins red on the hill: while both teams stand on it
 * nobody scores for three seconds. Blue walks off, and red's hundredth point wins the round.
 */
async function round(r: Round): Promise<void> {
  const game = KING_OF_THE_HILL;
  const points = `${game.namespace}.king_of_the_hill.points`;
  await gameLoads(r, game);
  const players = await r.standIns('kh', 'amy', 'ben');
  r.tick = await r.now();
  await r.loadArena();
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      const red = await onTeam(r, game, players, 'red');
      const blue = await onTeam(r, game, players, 'blue');
      r.check(
        red !== undefined && blue !== undefined,
        'the two players are not split into red and blue',
      );
      const redP = red as Player;
      const blueP = blue as Player;
      r.mark('a round starts with its players', `${redP.name} red, ${blueP.name} blue`);
      await r.act(`tp ${redP.name} ${HILL.join(' ')}`);
      const from = r.tick;
      const fifth = await r.within(140, "red's fifth point on the hill", async () => {
        const b = r.batch();
        const got = b.score(redP.name, points);
        await b.send();
        return (got.value ?? 0) >= 5;
      });
      {
        // The Java test reads the time one tick after its wait ends: here between one after the
        // first tick the fifth point can have come on and one after the tick it was read on.
        const earliest = r.tick + 1 - from;
        const latest = fifth + 1 - from;
        const b = r.batch();
        const none = b.score(blueP.name, points);
        b.silent(
          `tp ${blueP.name} ${(HILL[0] as number) + 1} ${HILL[1]} ${(HILL[2] as number) + 1}`,
        );
        r.tick = await b.send();
        r.check(
          earliest >= 80 && latest <= 125,
          `five points took ${earliest} to ${latest} ticks, not about 100`,
        );
        r.check(
          none.value === undefined || none.value === 0,
          `blue scored off the hill: ${none.value}`,
        );
      }
      await r.waitTicks(2);
      let kept: number | undefined;
      {
        const b = r.batch();
        const got = b.score(redP.name, points);
        r.tick = await b.send();
        kept = got.value;
      }
      await r.waitTicks(60);
      {
        const b = r.batch();
        const got = b.score(redP.name, points);
        const none = b.score(blueP.name, points);
        b.silent(`tp ${blueP.name} 18.5 101 0.5`);
        b.silent(`scoreboard players set ${redP.name} ${points} 99`);
        r.tick = await b.send();
        r.equal(got.value, kept, "red's points on a contested hill");
        r.check(
          none.value === undefined || none.value === 0,
          `blue scored on a contested hill: ${none.value}`,
        );
      }
      await r.within(
        60,
        "red's hundredth point winning the round",
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const redWon = b.has(redP.name, game.tag('winner'));
        const blueWon = b.has(blueP.name, game.tag('winner'));
        r.tick = await b.send();
        r.check(redWon.value === true, 'red did not win');
        r.check(blueWon.value === false, 'blue won');
        r.check(
          (await r.chatOf(redP)).some((line) =>
            line.endsWith(`${redP.name} won the round of King of the hill!`),
          ),
          `no winner's line: ${JSON.stringify(redP.bot.chat)}`,
        );
        r.mark('the win condition ends it', "red's hundredth point");
      }
      await r.untilState(game, WAITING, 200);
      await r.act(`function ${game.fn('stop')}`);
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function kingOfTheHill(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'kingOfTheHillTheOnlyTeamOnTheHillScoresAndAContestedHillScoresForNobody',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'kingOfTheHillTickCost', KING_OF_THE_HILL, 'khc', undefined);
  return rows;
}
