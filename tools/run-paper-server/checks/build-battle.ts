/**
 * Build battle on Paper (B790): `buildBattleBuildersStayOnTheirPlotsAndTheVotesAreAdded` and the
 * tick time reading that replaces `buildBattleTickCost`, replayed by stand-in players and console
 * commands (see `round.ts`). Every `/trigger` is typed by a player's client, as a player who is
 * not an operator.
 */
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

export const BUILD_BATTLE = new Game('msm_sample_build_battle', 'build_battle');

const HOMES = [
  [-30.5, 101, 21.5],
  [-9.5, 101, 21.5],
  [11.5, 101, 21.5],
];
const WALL = [-40, 105, 20];
const BUILT = [-31, 101, 18];
const VOTES = [
  [5, 5],
  [1, 1],
  [2, 3],
];

function near(pos: readonly number[], expected: readonly number[]): boolean {
  return pos.length === 3 && pos.every((v, i) => Math.abs(v - (expected[i] ?? Number.NaN)) < 0.01);
}

async function round(r: Round): Promise<void> {
  const game = BUILD_BATTLE;
  const plot = `${game.namespace}.msm_plot`;
  const vote = `${game.namespace}.msm_vote`;
  const points = `${game.namespace}.build_battle.points`;
  await gameLoads(r, game);
  const players = await r.standIns('bb', 'amy', 'ben', 'cat');
  r.tick = await r.now();
  await r.loadArena();
  const byPlot: Player[] = [];
  const wallIs = async (block: string) => {
    const b = r.batch();
    const t = b.test(`block ${WALL.join(' ')} ${block}`);
    await b.send();
    return t.value === true;
  };
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      await r.within(5, 'every player on a plot', async () => {
        const b = r.batch();
        const n = players.map((p) => b.score(p.name, plot));
        await b.send();
        return n.every((x) => x.value !== undefined);
      });
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          plot: b.score(p.name, plot),
          pos: b.pos(p.name),
          mode: b.mode(p.name),
        }));
        const theme = b.score(game.holder('theme'), game.objective);
        const wall = b.test(`block ${WALL.join(' ')} minecraft:barrier`);
        r.tick = await b.send();
        const dealt = read.map((x) => x.plot.value);
        for (const x of read) {
          const n = x.plot.value ?? 0;
          r.check(
            n >= 1 && n <= 3 && byPlot[n - 1] === undefined,
            `the plots dealt: ${JSON.stringify(dealt)}`,
          );
          byPlot[n - 1] = x.p;
          r.check(
            near(x.pos.value, HOMES[n - 1] ?? []),
            `${x.p.name} on plot ${n}: ${x.pos.value.join(' ')}`,
          );
          r.equal(x.mode.value, 'creative', `${x.p.name} building`);
        }
        r.check(
          theme.value !== undefined && theme.value >= 1 && theme.value <= 12,
          `no theme rolled: ${theme.value}`,
        );
        r.check(await r.anyHears('The theme is: '), 'no line for the theme');
        r.check(wall.value === true, "plot 1's wall");
        await r.act(
          `setblock ${BUILT.join(' ')} minecraft:gold_block`,
          `tp ${byPlot[0]?.name} 0.5 101 0.5`,
        );
        r.mark('a round starts with its players', `plots ${byPlot.map((p) => p.name).join(', ')}`);
      }
      await r.within(5, 'the builder moved back to plot 1', async () => {
        const b = r.batch();
        const pos = b.pos((byPlot[0] as Player).name);
        await b.send();
        return near(pos.value, HOMES[0] ?? []);
      });
      await r.act(`setblock ${WALL.join(' ')} minecraft:air`);
      await r.within(130, "plot 1's wall put back", () => wallIs('minecraft:barrier'));
      for (const p of players) {
        const typed = await r.playerCommand(p, `trigger ${game.namespace}.msm_built`);
        r.check(!typed.refused, `${p.name}'s /trigger was refused: ${JSON.stringify(typed.lines)}`);
      }
      await r.within(40, 'judging starting early', () =>
        r.anyHears('Building is over: now everyone judges each plot in turn.'),
      );
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        r.tick = await b.send();
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} judging`);
      }
      for (let k = 0; k < 3; k++) {
        const builder = byPlot[k] as Player;
        const sum = (VOTES[k]?.[0] ?? 0) + (VOTES[k]?.[1] ?? 0);
        await r.within(60, `plot ${k + 1} judged`, async () => {
          const b = r.batch();
          const at = b.score(game.holder('vote_plot'), game.objective);
          const judged = b.has(builder.name, game.tag('judged'));
          await b.send();
          return at.value === k + 1 && judged.value === true;
        });
        const own = await r.playerCommand(builder, `trigger ${vote} set 5`);
        r.check(own.refused, `${builder.name} could vote for their own plot`);
        let v = 0;
        for (const p of players) {
          if (p === builder) continue;
          const typed = await r.playerCommand(p, `trigger ${vote} set ${VOTES[k]?.[v++]}`);
          r.check(!typed.refused, `${p.name}'s vote was refused: ${JSON.stringify(typed.lines)}`);
        }
        await r.within(60, `plot ${k + 1}'s votes added`, async () => {
          const b = r.batch();
          const got = b.score(builder.name, points);
          await b.send();
          return got.value === sum;
        });
        r.check(
          await r.anyHears(`${builder.name} got ${sum} points for their plot.`),
          `no line for plot ${k + 1}'s points`,
        );
        r.tick = r.observed;
      }
      await r.within(
        60,
        'the round ending after the last plot',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = byPlot.map((p) => b.has(p.name, game.tag('winner')));
        r.tick = await b.send();
        r.check(won[0]?.value === true, 'the most points did not win');
        r.check(won[1]?.value === false && won[2]?.value === false, 'fewer points won');
        r.check(
          await r.anyHears(`${byPlot[0]?.name} won the round of Build battle!`),
          "no winner's line",
        );
        r.mark('the win condition ends it', 'the most points');
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const gold = b.test(`block ${BUILT.join(' ')} minecraft:gold_block`);
        r.tick = await b.send();
        r.check(gold.value === true, 'the build before the next round');
      }
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const air = b.test(`block ${BUILT.join(' ')} minecraft:air`);
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        r.check(air.value === true, "plot 1 after the next round's start");
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function buildBattle(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'buildBattleBuildersStayOnTheirPlotsAndTheVotesAreAdded',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'buildBattleTickCost', BUILD_BATTLE, 'bbc', undefined);
  return rows;
}
