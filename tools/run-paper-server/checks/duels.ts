/**
 * Duels on Paper (B790): `duelsABestOfThreeIsWonTwoToOneWithAChosenKitAndTheDefaultKit` and the
 * tick time reading that replaces `duelsTickCost`, replayed by stand-in players and console
 * commands (see `round.ts`).
 */
import {
  begin,
  COUNTDOWN,
  close,
  ENDING,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const DUELS = new Game('msm_sample_duels', 'duels');

/** The fixture's Duels lobby: the balcony behind glass. */
const LOBBY = [0.5, 104, -7.5];

/**
 * Two players, a best of three. In the countdown Amy picks the bow from the kit menu
 * (`/trigger <ns>.msm_kit set 2`, typed as the dialog's button runs it) and Ben picks nothing.
 * Each round Amy plays with the bow kit and Ben with the default sword kit. Amy wins round 1,
 * Ben round 2 and Amy round 3: Amy wins the match 2 to 1, and everyone goes back to the lobby.
 */
async function round(r: Round): Promise<void> {
  const game = DUELS;
  const wins = `${game.namespace}.msm_wins`;
  await gameLoads(r, game);
  const players = await r.standIns('du', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  await handingBack(
    r,
    game,
    async () => {
      await r.untilState(game, COUNTDOWN, 100);
      const pick = await r.playerCommand(amy, `trigger ${game.namespace}.msm_kit set 2`);
      r.check(!pick.refused, `amy could not pick a kit: ${JSON.stringify(pick.lines)}`);
      await r.within(5, "amy's pick said", () => r.hears(amy, 'You will play with the Bow kit.'));
      const winners = [amy, ben, amy];
      for (const [i, winner] of winners.entries()) {
        const n = i + 1;
        const loser = winner === amy ? ben : amy;
        await r.shortenCountdown(game, 300);
        await r.untilState(game, PLAYING, 40);
        {
          const b = r.batch();
          const ins = players.map((p) => b.has(p.name, game.tag('in')));
          const bows = b.items(amy.name, 'minecraft:bow');
          const amySwords = b.items(amy.name, 'minecraft:iron_sword');
          const benSwords = b.items(ben.name, 'minecraft:iron_sword');
          r.tick = await b.send();
          r.check(
            ins.every((x) => x.value === true),
            `both not in round ${n}`,
          );
          r.check(bows.value >= 1, `amy's chosen bow kit in round ${n}`);
          r.equal(amySwords.value, 0, `amy given the default kit in round ${n}`);
          r.check(benSwords.value >= 1, `ben's default sword kit in round ${n}`);
          r.check(
            await r.hears(amy, `Round ${n} of 3 of the match: the first to win 2 rounds wins it.`),
            `no line for round ${n}: ${JSON.stringify(amy.bot.chat)}`,
          );
          if (n === 1)
            r.mark('a round starts with its players', 'both in round 1, amy with the bow kit');
        }
        await r.kill(winner.name, loser.name);
        await r.waitTicks(1);
        {
          const b = r.batch();
          const state = b.score(game.holder('state'), game.objective);
          const won = b.has(winner.name, game.tag('winner'));
          r.tick = await b.send();
          r.equal(state.value, ENDING, `round ${n} after a kill`);
          r.check(won.value === true, `${winner.name} did not win round ${n}`);
          loser.bot.respawn();
        }
      }
      {
        const b = r.batch();
        const amyWins = b.score(amy.name, wins);
        const benWins = b.score(ben.name, wins);
        r.tick = await b.send();
        r.equal(amyWins.value, 2, "amy's rounds won");
        r.equal(benWins.value, 1, "ben's rounds won");
        r.check(
          await r.hears(amy, 'du_amy has won 1 of the 2 rounds needed.'),
          "no line for amy's first round",
        );
        r.check(
          await r.hears(amy, 'du_ben has won 1 of the 2 rounds needed.'),
          "no line for ben's round",
        );
        r.check(
          await r.hears(amy, 'du_amy won the match of Duels!'),
          `no line for the match: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.mark('the win condition ends it', 'amy wins the match 2 to 1');
      }
      await r.within(200, 'both back in the lobby after the match', async () => {
        const b = r.batch();
        const read = players.map((p) => ({
          pos: b.pos(p.name),
          in: b.has(p.name, game.tag('in')),
        }));
        await b.send();
        return read.every((x) => x.in.value === false && close(x.pos.value, LOBBY));
      });
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        r.tick = await b.send();
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} back in the lobby`);
        r.check(
          !(await r.hears(amy, 'Nobody won 2 rounds in 3: the match of Duels is a draw.')),
          'a draw was said',
        );
      }
      await r.act(`function ${game.fn('stop')}`);
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function duels(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'duelsABestOfThreeIsWonTwoToOneWithAChosenKitAndTheDefaultKit',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'duelsTickCost', DUELS, 'duc', undefined);
  return rows;
}
