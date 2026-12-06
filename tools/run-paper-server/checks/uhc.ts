/**
 * UHC on Paper (B790): `uhcNoNaturalHealingInTheRound` and the tick time reading that replaces
 * `uhcTickCost`, replayed by stand-in players and console commands (see `round.ts`).
 *
 * The GameTest's `feed` sets a player's health, food and saturation directly. A console has no
 * command for health: here the player is brought down to the health with `generic_kill` damage
 * (it passes armour and protection, and no game counts it as a hit) and fed with the Saturation
 * effect (food 20; saturation up to the food level, not 5: it only speeds healing where healing
 * is on, and the round's check is that there is none).
 */
import {
  begin,
  COUNTDOWN,
  DAMAGE,
  ENDING,
  Failed,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Player,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const UHC = new Game('msm_sample_uhc', 'uhc');

/** The player at `health` with a full belly, as one step. */
async function feed(r: Round, player: Player, health: number): Promise<void> {
  const b = r.batch();
  const now = b.data(`entity ${player.name} Health`);
  await b.send();
  const current = Number.parseFloat(now.value ?? 'NaN');
  if (!(current >= health))
    throw new Failed(`${player.name} is at ${current}, under ${health}: cannot feed to it`);
  const b2 = r.batch();
  if (current > health)
    b2.run(`damage ${player.name} ${current - health} minecraft:generic_kill`, DAMAGE);
  b2.silent(`effect give ${player.name} minecraft:saturation 1 255 true`);
  const after = b2.data(`entity ${player.name} Health`);
  r.tick = await b2.send();
  r.equal(Number.parseFloat(after.value ?? 'NaN'), health, `${player.name}'s health once fed`);
}

async function round(r: Round): Promise<void> {
  const game = UHC;
  const health = `${game.namespace}.msm_health`;
  await gameLoads(r, game);
  const players = await r.standIns('uhc', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const healthOf = async (p: Player) => {
    const b = r.batch();
    const h = b.data(`entity ${p.name} Health`);
    await b.send();
    return Number.parseFloat(h.value ?? 'NaN');
  };
  await handingBack(
    r,
    game,
    async () => {
      await r.untilState(game, COUNTDOWN, 60);
      await feed(r, amy, 10);
      await r.within(
        60,
        'amy healing by herself before the round',
        async () => (await healthOf(amy)) > 10,
      );
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const regen = b.rule('natural_health_regeneration');
        const apples = b.items(amy.name, 'minecraft:golden_apple');
        const inRound = players.map((p) => b.has(p.name, game.tag('in')));
        r.tick = await b.send();
        r.equal(regen.value, 0, 'natural healing in the round');
        const { border, slots } = await r.saved();
        r.equal(slots[1], health, 'the objective shown in below_name');
        r.equal(slots[0], health, 'the objective shown in list');
        r.equal(apples.value, 2, "amy's kit");
        r.equal(border.size, 1000, "the border's size");
        r.equal(border.damage, 0.5, "the border's damage");
        r.equal(border.buffer, 2, "the border's buffer");
        r.mark(
          'a round starts with its players',
          `in the round: ${inRound.map((x) => x.value).join(', ')}`,
        );
        await feed(r, amy, 10);
      }
      await r.waitTicks(100);
      {
        const b = r.batch();
        const h = b.data(`entity ${amy.name} Health`);
        const score = b.score(amy.name, health);
        r.tick = await b.send();
        r.equal(Number.parseFloat(h.value ?? 'NaN'), 10, "amy's health five seconds later");
        r.equal(score.value, 10, "amy's health score");
      }
      await r.kill(amy.name, ben.name);
      await r.within(
        10,
        'the round ending with one player left',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = b.has(amy.name, game.tag('winner'));
        const regen = b.rule('natural_health_regeneration');
        r.tick = await b.send();
        r.check(won.value === true, 'amy did not win');
        r.check(
          await r.hears(amy, 'uhc_amy won the round of UHC!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.equal(regen.value, 1, 'natural healing after the round');
        r.mark('the win condition ends it', 'amy the last one');
        ben.bot.respawn();
        await r.act(`function ${game.fn('stop')}`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function uhc(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'uhcNoNaturalHealingInTheRound', MILESTONES, round);
  await tickTime(ctx, rows, 'uhcTickCost', UHC, 'uhcc', undefined);
  return rows;
}
