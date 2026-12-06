/**
 * Sky battles on Paper (B790): `skyBattlesIslandsArePlacedAndChestsRollWhenOpened` and the tick
 * time reading that replaces `skyBattlesTickCost`, replayed by stand-in players and console
 * commands (see `round.ts`).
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

export const SKY_BATTLES = new Game('msm_sample_sky_battles', 'sky_battles');

const LOBBY = [0.5, 101, 0.5];
const SPOTS = [
  [16.5, 101, 0.5],
  [11.5, 101, 11.5],
  [0.5, 101, 16.5],
  [-10.5, 101, 11.5],
  [-15.5, 101, 0.5],
  [-10.5, 101, -10.5],
  [0.5, 101, -15.5],
  [11.5, 101, -10.5],
];
const ISLAND_CHEST = [16, 101, -2];
const MIDDLE_CHEST = [3, 101, 3];

function near(pos: readonly number[], expected: readonly number[]): boolean {
  return pos.length === 3 && pos.every((v, i) => Math.abs(v - (expected[i] ?? Number.NaN)) < 0.01);
}

/**
 * Two players wait on the middle island in adventure mode; the round places every island and
 * sends each player to an island of their own with the kit, inside a 42 block border. Every
 * chest is given its loot table, which rolls when first opened: Amy opens her island's chest.
 * Ben falls below the islands and is out; Amy wins; both go back and the islands are cleared.
 */
async function round(r: Round): Promise<void> {
  const game = SKY_BATTLES;
  await gameLoads(r, game);
  const players = await r.standIns('sb', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  await handingBack(
    r,
    game,
    async () => {
      await r.within(60, 'both players on the middle island', async () => {
        const b = r.batch();
        const ps = players.map((p) => b.pos(p.name));
        await b.send();
        return ps.every((p) => JSON.stringify(p.value) === JSON.stringify(LOBBY));
      });
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        r.tick = await b.send();
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} in the lobby`);
      }
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          pos: b.pos(p.name),
          mode: b.mode(p.name),
          picks: b.items(p.name, 'minecraft:wooden_pickaxe'),
        }));
        const chest = b.test(`block ${ISLAND_CHEST.join(' ')} minecraft:chest`);
        const islandRolls = r.rolls(b, ISLAND_CHEST, `${game.namespace}:sky_battles/island_chest`);
        const stacks = r.stacksIn(b, ISLAND_CHEST);
        const middleRolls = r.rolls(b, MIDDLE_CHEST, `${game.namespace}:sky_battles/middle_chest`);
        b.silent(`tp ${amy.name} 16.5 101 -0.5`);
        r.tick = await b.send();
        const taken: string[] = [];
        for (const x of read) {
          const spot = SPOTS.find((s) => near(x.pos.value, s));
          r.check(
            spot !== undefined,
            `${x.p.name} is not on a start spot: ${x.pos.value.join(' ')}`,
          );
          r.check(!taken.includes(String(spot)), `two players on one spot ${String(spot)}`);
          taken.push(String(spot));
          r.equal(x.mode.value, 'survival', `${x.p.name} in the round`);
          r.equal(x.picks.value, 1, `${x.p.name}'s starting kit`);
        }
        r.check(chest.value === true, "the first island's chest");
        r.check(islandRolls.value === true, 'the island chest has no loot table to roll');
        r.equal(stacks.value, 0, "the island chest's items before it is opened");
        r.check(middleRolls.value === true, 'the middle chest has no loot table to roll');
        const { border } = await r.saved();
        r.equal(border.size, 42, "the border's size");
        r.mark('a round starts with its players', 'each on an island of their own');
      }
      {
        const opened = await r.openChest(amy, ISLAND_CHEST);
        const b = r.batch();
        const kept = r.hasLootTable(b, ISLAND_CHEST);
        const stacks = r.stacksIn(b, ISLAND_CHEST);
        await b.send();
        r.check(opened, 'the chest did not open for amy');
        r.check(kept.value === false, 'the chest kept its loot table once opened');
        r.check((stacks.value ?? 0) > 0, 'the chest rolled no loot when opened');
        amy.bot.closeScreen();
        await r.act(`tp ${ben.name} 0.5 70 30.5`);
      }
      await r.within(
        20,
        'the round ending after ben fell',
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const out = b.has(ben.name, game.tag('out'));
        const amyWon = b.has(amy.name, game.tag('winner'));
        const benWon = b.has(ben.name, game.tag('winner'));
        r.tick = await b.send();
        r.check(out.value === true, 'ben is not out after falling');
        r.check(amyWon.value === true, 'amy did not win');
        r.check(benWon.value === false, 'ben won');
        r.check(
          await r.hears(amy, 'sb_amy won the round of Sky battles!'),
          `no winner's line: ${JSON.stringify(amy.bot.chat)}`,
        );
        r.mark('the win condition ends it', 'ben fell; amy the last one');
        ben.bot.respawn();
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const read = players.map((p) => ({ p, pos: b.pos(p.name), mode: b.mode(p.name) }));
        const air = b.test(`block ${ISLAND_CHEST.join(' ')} minecraft:air`);
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        for (const x of read) {
          r.check(
            near(x.pos.value, LOBBY),
            `${x.p.name} back on the middle island: ${x.pos.value.join(' ')}`,
          );
          r.equal(x.mode.value, 'adventure', `${x.p.name} back in the lobby`);
        }
        r.check(air.value === true, 'the islands after the round');
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function skyBattles(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'skyBattlesIslandsArePlacedAndChestsRollWhenOpened', MILESTONES, round);
  await tickTime(ctx, rows, 'skyBattlesTickCost', SKY_BATTLES, 'sbc', undefined);
  return rows;
}
