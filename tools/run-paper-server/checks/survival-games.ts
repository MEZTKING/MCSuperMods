/**
 * Survival games on Paper (B790): `survivalGamesTheSafeStartStopsHitsAndTheChestsAreFilledAgain`
 * and the tick time reading that replaces `survivalGamesTickCost`, replayed by stand-in players
 * and console commands (see `round.ts`). A hit is the console's `damage` with a player attack's
 * damage type by the hitter: "Target is invulnerable" when the hit hurts nobody.
 */
import {
  begin,
  DAMAGE,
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

export const SURVIVAL_GAMES = new Game('msm_sample_survival_games', 'survival_games');

const CHEST = [3, 101, 0];

async function round(r: Round): Promise<void> {
  const game = SURVIVAL_GAMES;
  const table = `${game.namespace}:survival_games/centre_chest`;
  await gameLoads(r, game);
  const players = await r.standIns('sg', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const health = (b: ReturnType<Round['batch']>) => b.data(`entity ${ben.name} Health`);
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const pvp = b.rule('pvp');
        const bread = b.items(amy.name, 'minecraft:bread');
        const rolls = r.rolls(b, CHEST, table);
        const inRound = players.map((p) => b.has(p.name, game.tag('in')));
        r.tick = await b.send();
        r.equal(pvp.value, 0, 'the pvp rule in the safe start');
        r.check(
          await r.hears(amy, 'Safe start: nobody can hurt another player for 30 seconds.'),
          `no safe start line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.equal(bread.value, 2, "amy's starting kit");
        r.check(rolls.value === true, "the ring's chest has no loot table to roll");
        r.mark(
          'a round starts with its players',
          `in the round: ${inRound.map((x) => x.value).join(', ')}`,
        );
      }
      // Past the protection after joining (60 ticks), so only the safe start can stop the hit.
      await r.waitTicks(70);
      {
        const b = r.batch();
        const hit = b.run(`damage ${ben.name} 2 minecraft:player_attack by ${amy.name}`, DAMAGE);
        const h = health(b);
        b.silent(r.setHolder(game, 'grace', 1));
        r.tick = await b.send();
        r.check(
          hit.value?.startsWith('Applied') !== true,
          `a hit hurt in the safe start: ${hit.value}`,
        );
        r.equal(
          Number.parseFloat(h.value ?? 'NaN'),
          20,
          "ben's health after a hit in the safe start",
        );
      }
      await r.within(40, "the safe start's end", async () => {
        await r.now();
        return await r.hears(amy, 'The safe start is over: players can hurt each other now.');
      });
      {
        const b = r.batch();
        const pvp = b.rule('pvp');
        const hit = b.run(`damage ${ben.name} 2 minecraft:player_attack by ${amy.name}`, DAMAGE);
        const h = health(b);
        b.silent(`tp ${ben.name} 3.5 101 2.5`);
        r.tick = await b.send();
        r.equal(pvp.value, 1, 'the pvp rule after the safe start');
        r.check(
          hit.value?.startsWith('Applied') === true,
          `a hit did not hurt after the safe start: ${hit.value}`,
        );
        r.equal(Number.parseFloat(h.value ?? 'NaN'), 18, "ben's health after a hit");
      }
      {
        const opened = await r.openChest(ben, CHEST);
        const b = r.batch();
        const stacks = r.stacksIn(b, CHEST);
        await b.send();
        r.check(opened, 'the chest did not open for ben');
        r.check((stacks.value ?? 0) > 0, 'the chest rolled no loot when opened');
        ben.bot.closeScreen();
        // Ben takes everything; then the refill's schedule (every two minutes) comes round now.
        const b2 = r.batch();
        b2.silent(`data merge block ${CHEST.join(' ')} {Items:[]}`);
        const kept = r.hasLootTable(b2, CHEST);
        b2.silent(`schedule function ${game.fn('loot_refill/again')} 1t replace`);
        r.tick = await b2.send();
        r.check(kept.value === false, 'the emptied chest has a loot table');
      }
      await r.within(40, 'the chests filled again', async () => {
        const b = r.batch();
        const rolls = r.rolls(b, CHEST, table);
        await b.send();
        return rolls.value === true;
      });
      r.check(
        await r.hears(amy, 'The chests are filled again.'),
        `no line for the refill: ${JSON.stringify(amy.bot.chat)}`,
      );
      r.tick = await r.now();
      await r.kill(amy.name, ben.name);
      await r.within(
        10,
        'the round ending with one player left',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = b.has(amy.name, game.tag('winner'));
        const pvp = b.rule('pvp');
        r.tick = await b.send();
        r.check(won.value === true, 'amy did not win');
        r.check(
          await r.hears(amy, 'sg_amy won the round of Survival games!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.equal(pvp.value, 1, 'the pvp rule after the round');
        r.mark('the win condition ends it', 'amy the last one');
        ben.bot.respawn();
        await r.act(`function ${game.fn('stop')}`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function survivalGames(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'survivalGamesTheSafeStartStopsHitsAndTheChestsAreFilledAgain',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'survivalGamesTickCost', SURVIVAL_GAMES, 'sgc', undefined);
  return rows;
}
