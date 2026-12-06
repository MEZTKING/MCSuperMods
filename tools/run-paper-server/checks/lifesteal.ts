/**
 * Lifesteal on Paper (B790): `lifestealAKillMovesAHeartAndAPlayerWithNoneIsKeptOutForATime` and
 * the tick time reading that replaces `lifestealTickCost`, replayed by stand-in players and
 * console commands (see `round.ts`).
 */
import {
  begin,
  COUNTDOWN,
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

export const LIFESTEAL = new Game('msm_sample_lifesteal', 'lifesteal');

/**
 * Three players. A round starts once two are on (its countdown cut short); everyone has 10
 * hearts and the most health of 20. Amy kills Ben: Amy has 11 hearts and a most of 22, Ben 9 and
 * 18, kept through his respawn. Cat is set to one heart and killed: she has none left, is told
 * so, is kept out as a spectator and is back after about 100 ticks in survival with 3 hearts and
 * a most of 6. Ben and Cat at one heart each are killed in turn: Amy wins; the round's end
 * forgets the hearts and the next round counts down.
 */
async function round(r: Round): Promise<void> {
  const game = LIFESTEAL;
  const hearts = game.mechanic('hearts');
  await gameLoads(r, game);
  const [amy, ben, cat] = await r.join(['ls_amy', 'ls_ben', 'ls_cat'], (i) => [
    4.5 + 2 * i,
    100,
    4.5,
  ]);
  if (amy === undefined || ben === undefined || cat === undefined) return;
  const players = [amy, ben, cat];
  r.tick = await r.now();
  await r.loadArena();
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
          in: b.has(p.name, game.tag('in')),
          hearts: b.score(p.name, hearts),
          max: b.maxHealth(p.name),
          mode: b.mode(p.name),
        }));
        r.tick = await b.send();
        for (const x of read) {
          r.check(x.in.value === true, `${x.p.name} is not in the round`);
          r.equal(x.hearts.value, 10, `${x.p.name}'s hearts at the start`);
          r.equal(x.max.value, 20, `${x.p.name}'s most health at the start`);
          r.equal(x.mode.value, 'survival', `${x.p.name}'s game mode`);
        }
        r.mark('a round starts with its players', 'three players in, 10 hearts each');
      }
      await r.kill(amy.name, ben.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const amyHearts = b.score(amy.name, hearts);
        const amyMax = b.maxHealth(amy.name);
        const benHearts = b.score(ben.name, hearts);
        const benMax = b.maxHealth(ben.name);
        r.tick = await b.send();
        r.equal(amyHearts.value, 11, "the winner's hearts after a kill");
        r.equal(amyMax.value, 22, "the winner's most health after a kill");
        r.equal(benHearts.value, 9, "the loser's hearts after a kill");
        r.equal(benMax.value, 18, "the loser's most health after a kill");
        r.check(
          await r.hears(amy, 'ls_amy took a heart from ls_ben.'),
          `no line for the heart taken: ${JSON.stringify(amy.bot.chat)}`,
        );
        ben.bot.respawn();
      }
      await r.within(5, 'ben respawned in the round', async () => {
        const b = r.batch();
        const dead = b.has(ben.name, game.tag('dead'));
        await b.send();
        return dead.value === false;
      });
      {
        const b = r.batch();
        const max = b.maxHealth(ben.name);
        const mode = b.mode(ben.name);
        b.run(`scoreboard players set ls_cat ${hearts} 1`);
        r.tick = await b.send();
        r.equal(max.value, 18, "the loser's most health after respawning");
        r.equal(mode.value, 'survival', 'ben after respawning');
      }
      await r.kill(amy.name, cat.name);
      await r.waitTicks(1);
      let keptOutAt = 0;
      {
        const b = r.batch();
        const catHearts = b.score(cat.name, hearts);
        const amyHearts = b.score(amy.name, hearts);
        const amyMax = b.maxHealth(amy.name);
        const tags = ['ran_out', 'kept_out', 'out'].map((tag) => ({
          tag,
          has: b.has(cat.name, game.tag(tag)),
        }));
        const catIn = b.has(cat.name, game.tag('in'));
        const mode = b.mode(cat.name);
        const state = b.score(game.holder('state'), game.objective);
        keptOutAt = await b.send();
        r.tick = keptOutAt;
        r.equal(catHearts.value, 0, "cat's hearts at zero");
        r.equal(amyHearts.value, 12, "amy's hearts after a second kill");
        r.equal(amyMax.value, 24, "amy's most health after a second kill");
        for (const t of tags) r.check(t.has.value === true, `cat is not tagged ${t.tag}`);
        r.check(catIn.value === false, 'cat is still in the round at zero hearts');
        r.equal(mode.value, 'spectator', 'cat at zero hearts');
        r.check(
          await r.hears(amy, 'ls_cat has no hearts left.'),
          `no line for no hearts left: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.equal(state.value, PLAYING, 'the round with two players in');
        cat.bot.respawn();
      }
      await r.within(5, 'cat respawned', async () => {
        const b = r.batch();
        const dead = b.has(cat.name, game.tag('dead'));
        await b.send();
        return dead.value === false;
      });
      {
        const b = r.batch();
        const mode = b.mode(cat.name);
        r.tick = await b.send();
        r.equal(mode.value, 'spectator', 'cat after respawning while kept out');
      }
      const back = await r.within(140, 'cat back after the time kept out', async () => {
        const b = r.batch();
        const has = b.has(cat.name, game.tag('in'));
        await b.send();
        return has.value === true;
      });
      {
        // The Java test reads the time one tick after its wait ends: the earliest and latest
        // such tick here are one after the first tick she can have come back on and the tick
        // she was read back on.
        const earliest = r.tick + 1 - keptOutAt;
        const latest = back + 1 - keptOutAt;
        const b = r.batch();
        const kept = b.has(cat.name, game.tag('kept_out'));
        const mode = b.mode(cat.name);
        const catHearts = b.score(cat.name, hearts);
        const catMax = b.maxHealth(cat.name);
        b.run(`scoreboard players set ls_ben ${hearts} 1`);
        b.run(`scoreboard players set ls_cat ${hearts} 1`);
        r.tick = await b.send();
        r.check(
          earliest >= 95 && latest <= 125,
          `cat came back after ${earliest} to ${latest} ticks, not about 100`,
        );
        r.check(kept.value === false, 'cat still kept out');
        r.equal(mode.value, 'survival', 'cat back in the round');
        r.equal(catHearts.value, 3, "cat's hearts when back");
        r.equal(catMax.value, 6, "cat's most health when back");
        r.check(
          await r.hears(amy, 'ls_cat is back with 3 hearts.'),
          `no line for cat's return: ${JSON.stringify(amy.bot.chat)}`,
        );
      }
      await r.kill(amy.name, ben.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const out = b.has(ben.name, game.tag('out'));
        const state = b.score(game.holder('state'), game.objective);
        r.tick = await b.send();
        r.check(out.value === true, 'ben is not out at zero hearts');
        r.equal(state.value, PLAYING, 'the round with amy and cat in');
      }
      await r.kill(amy.name, cat.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const state = b.score(game.holder('state'), game.objective);
        const winners = players.map((p) => b.has(p.name, game.tag('winner')));
        const after = players.map((p) => ({
          p,
          max: b.maxHealth(p.name),
          hearts: b.score(p.name, hearts),
        }));
        r.tick = await b.send();
        r.equal(state.value, ENDING, 'the round after the last one with hearts is left');
        r.check(winners[0]?.value === true, 'amy did not win');
        r.check(winners[1]?.value === false && winners[2]?.value === false, 'a loser won');
        r.check(
          await r.hears(amy, 'ls_amy won the round of Lifesteal!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        for (const x of after) {
          r.equal(x.max.value, 20, `${x.p.name}'s most health after the round`);
          r.check(x.hearts.value === undefined, `${x.p.name} still has hearts after the round`);
        }
        r.mark('the win condition ends it', 'amy the last one with hearts');
        ben.bot.respawn();
        cat.bot.respawn();
      }
      // After the ending (5 seconds) the next round counts down at once.
      await r.untilState(game, COUNTDOWN, 140);
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          mode: b.mode(p.name),
          out: b.has(p.name, game.tag('out')),
        }));
        b.run(r.setHolder(game, 'state', 0));
        r.tick = await b.send();
        for (const x of read) {
          r.equal(x.mode.value, 'survival', `${x.p.name} before the next round`);
          r.check(x.out.value === false, `${x.p.name} still out before the next round`);
        }
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function lifesteal(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'lifestealAKillMovesAHeartAndAPlayerWithNoneIsKeptOutForATime',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'lifestealTickCost', LIFESTEAL, 'lsc', undefined);
  return rows;
}
