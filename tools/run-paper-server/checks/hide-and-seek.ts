/**
 * Hide and seek on Paper (B790): `hideAndSeekAHitOrAnArrowFindsAHiderAndTheRoundEndsBothWays` and
 * the tick time reading that replaces `hideAndSeekTickCost`, replayed by stand-in players and
 * console commands (see `round.ts`). The seeker's hit on a catch box is the seeker's client's
 * left click on the interaction entity it was sent.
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

export const HIDE_AND_SEEK = new Game('msm_sample_hide_and_seek', 'hide_and_seek');

async function round(r: Round): Promise<void> {
  const game = HIDE_AND_SEEK;
  const disguise = `${game.namespace}.msm_disguise`;
  const look = game.tag('disguise.look');
  const catchBox = game.tag('disguise.catch');
  await gameLoads(r, game);
  const players = await r.standIns('hs', 'amy', 'ben', 'cat');
  r.tick = await r.now();
  await r.loadArena();
  let seeker: Player | undefined;
  const hiders: Player[] = [];
  const looks = async () => {
    const b = r.batch();
    const n = b.count(`entity @e[type=minecraft:block_display,tag=${look}]`);
    await b.send();
    return n.value;
  };
  /** The selector of a hider's look or catch box: its number on the disguise objective. */
  const thingOf = async (type: string, tag: string, hider: Player) => {
    const b = r.batch();
    const n = b.score(hider.name, disguise);
    await b.send();
    return n.value === undefined
      ? undefined
      : `@e[type=${type},tag=${tag},scores={${disguise}=${n.value}},limit=1]`;
  };
  const effect = (p: Player, id: string) =>
    `entity @a[name=${p.name},nbt={active_effects:[{id:"minecraft:${id}"}]}]`;
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      await r.within(5, "the hiders' looks", async () => (await looks()) === 2);
      {
        const b = r.batch();
        const roles = players.map((p) => ({
          p,
          seeker: b.has(p.name, game.tag('role.seeker')),
          hider: b.has(p.name, game.tag('role.hider')),
        }));
        await b.send();
        seeker = roles.find((x) => x.seeker.value === true)?.p;
        hiders.push(...roles.filter((x) => x.hider.value === true).map((x) => x.p));
        r.check(seeker !== undefined && hiders.length === 2, 'not one seeker and two hiders');
        const s = seeker as Player;
        const b2 = r.batch();
        const held = b2.has(s.name, game.tag('held'));
        const speed = b2.attribute(s.name, 'minecraft:movement_speed');
        const blind = b2.test(effect(s, 'blindness'));
        const team = b2.test(
          `entity @a[name=${s.name},team=${game.namespace}.hide_and_seek.seekers]`,
        );
        const hidden = hiders.map((h) => ({
          h,
          disguised: b2.has(h.name, game.tag('disguised')),
          invisible: b2.test(effect(h, 'invisibility')),
        }));
        await b2.send();
        r.check(held.value === true, 'the seeker is not held');
        r.equal(speed.value, 0, "the held seeker's speed");
        r.check(blind.value === true, 'the seeker is not blind');
        r.check(team.value === true, "the seeker's team");
        for (const x of hidden) {
          r.check(x.disguised.value === true, `${x.h.name} is not disguised`);
          r.check(x.invisible.value === true, `${x.h.name} is not invisible`);
          const shown = await thingOf('minecraft:block_display', look, x.h);
          const box = await thingOf('minecraft:interaction', catchBox, x.h);
          const b3 = r.batch();
          const hasLook = shown === undefined ? { value: 0 } : b3.count(`entity ${shown}`);
          const hasBox = box === undefined ? { value: 0 } : b3.count(`entity ${box}`);
          await b3.send();
          r.check(hasLook.value > 0, `${x.h.name} has no look`);
          r.check(hasBox.value > 0, `${x.h.name} has no catch box`);
        }
        await r.act(`tp ${hiders[0]?.name} 6.5 101 6.5`);
        r.mark(
          'a round starts with its players',
          `${s.name} seeks, ${hiders.map((h) => h.name).join(' and ')} hide`,
        );
      }
      const s = seeker as Player;
      const first = hiders[0] as Player;
      const second = hiders[1] as Player;
      await r.within(5, 'the look following its hider', async () => {
        const shown = await thingOf('minecraft:block_display', look, first);
        const box = await thingOf('minecraft:interaction', catchBox, first);
        if (shown === undefined || box === undefined) return false;
        const b = r.batch();
        const a = b.pos(shown);
        const c = b.pos(box);
        await b.send();
        const close = (p: number[], q: number[]) =>
          p.length === 3 && Math.hypot(...p.map((v, i) => v - (q[i] ?? 0))) < 0.01;
        return close(a.value, [6, 101, 6]) && close(c.value, [6.5, 101, 6.5]);
      });
      await r.act(r.setHolder(game, 'head_start', 1));
      await r.within(30, 'the seeker let go', async () => {
        const b = r.batch();
        const held = b.has(s.name, game.tag('held'));
        await b.send();
        return held.value === false;
      });
      {
        const b = r.batch();
        const speed = b.attribute(s.name, 'minecraft:movement_speed');
        b.silent(`tp ${s.name} 6.5 101 8.5`);
        r.tick = await b.send();
        r.check((speed.value ?? 0) > 0, 'the seeker is still held');
        r.check(
          await r.hears(s, 'Go! Seekers can move.'),
          `no line for the head start's end: ${JSON.stringify(s.bot.chat)}`,
        );
      }
      {
        const box = await thingOf('minecraft:interaction', catchBox, first);
        const id = box === undefined ? undefined : await r.entityFor(s, box);
        r.check(id !== undefined, "the seeker's client was not sent the hider's catch box");
        await r.sync(s);
        await r.player(() => s.bot.attack(id as number));
      }
      await r.within(5, 'the hit hider found', async () => {
        const b = r.batch();
        const found = b.has(first.name, game.tag('role.seeker'));
        await b.send();
        return found.value === true;
      });
      {
        const b = r.batch();
        const disguised = b.has(first.name, game.tag('disguised'));
        const team = b.test(
          `entity @a[name=${first.name},team=${game.namespace}.hide_and_seek.seekers]`,
        );
        const n = b.count(`entity @e[type=minecraft:block_display,tag=${look}]`);
        const state = b.score(game.holder('state'), game.objective);
        r.tick = await b.send();
        r.check(
          await r.hears(s, `${first.name} was found!`),
          `no line for the find: ${JSON.stringify(s.bot.chat)}`,
        );
        r.check(disguised.value === false, 'the found hider is still disguised');
        r.check(team.value === true, "the found hider's team");
        r.equal(n.value, 1, 'the looks left');
        r.equal(state.value, PLAYING, 'the round with one hider left');
      }
      await r.shoot(first.name, second.name, 1, "the new seeker's arrow");
      await r.within(
        10,
        'the round ending with every hider found',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const found = b.has(second.name, game.tag('role.seeker'));
        const won = players.map((p) => ({ p, won: b.has(p.name, game.tag('winner')) }));
        r.tick = await b.send();
        r.check(found.value === true, 'the shot hider was not found');
        r.check(
          await r.hears(s, 'Every hider was found.'),
          `no line for the last find: ${JSON.stringify(s.bot.chat)}`,
        );
        for (const x of won)
          r.check(x.won.value === true, `${x.p.name} (a seeker now) did not win`);
        r.mark('the win condition ends it', 'every hider found');
      }
      await r.untilState(game, WAITING, 140);
      r.equal(await looks(), 0, 'looks left after the round');
      r.tick = r.observed;
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      await r.act(r.setHolder(game, 'time', 239));
      await r.within(
        40,
        'the round ending when the time is up',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          hider: b.has(p.name, game.tag('role.hider')),
          won: b.has(p.name, game.tag('winner')),
        }));
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        for (const x of read)
          r.equal(x.won.value, x.hider.value, `${x.p.name} (hider ${x.hider.value}) as a winner`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function hideAndSeek(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'hideAndSeekAHitOrAnArrowFindsAHiderAndTheRoundEndsBothWays',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'hideAndSeekTickCost', HIDE_AND_SEEK, 'hsc', undefined);
  return rows;
}
