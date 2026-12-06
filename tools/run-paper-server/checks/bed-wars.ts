/**
 * Bed Wars-style on Paper (B790): `bedWarsABrokenBedStopsRespawnsAndTheLastTeamWins` and the
 * tick time reading that replaces `bedWarsTickCost`, replayed by stand-in players and console
 * commands (see `round.ts`).
 *
 * The GameTest breaks blue's bed with the server's own `destroyBlock` for red, which needs no
 * reach; here red breaks it as a player does, by survival mining from blue's island (red is
 * sent there first).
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

export const BED_WARS = new Game('msm_sample_bed_wars', 'bed_wars');

const RED = { team: 'red', bedFoot: [20, 101, 0], spawn: [18.5, 101, 0.5] };
const BLUE = { team: 'blue', bedFoot: [-20, 101, 0], spawn: [-17.5, 101, 0.5] };
const RED_IRON = [19.5, 101, 2.5] as const;
const BRIDGE = [9, 100, 0];
const LOBBY = [0.5, 101, 0.5];
const MIDDLE = [-1.5, 101, 2.5];

/** A bed at `pos` (any colour). */
function bed(pos: readonly number[]): string {
  return `block ${pos.join(' ')} #minecraft:beds`;
}

function at(pos: readonly number[], expected: readonly number[]): boolean {
  return pos.length === 3 && pos.every((v, i) => Math.abs(v - (expected[i] ?? Number.NaN)) < 0.01);
}

async function round(r: Round): Promise<void> {
  const game = BED_WARS;
  const team = `${game.namespace}.bed_wars.`;
  await gameLoads(r, game);
  const players = await r.join(['bw_amy', 'bw_ben'], (i) => [4.5 + 2 * i, 100, 4.5]);
  r.tick = await r.now();
  await r.loadArena();
  let red: Player | undefined;
  let blue: Player | undefined;
  await handingBack(
    r,
    game,
    async () => {
      {
        const b = r.batch();
        const beds = [b.test(bed(RED.bedFoot)), b.test(bed(BLUE.bedFoot))];
        r.tick = await b.send();
        r.check(
          beds.every((x) => x.value === true),
          "the islands' beds were not placed",
        );
        r.equal(await r.worldSpawn(), [0, 101, 0], 'the world spawn');
      }
      await r.within(40, 'both players in the lobby', async () => {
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
          red: b.test(`entity @a[name=${p.name},team=${team}${RED.team}]`),
          blue: b.test(`entity @a[name=${p.name},team=${team}${BLUE.team}]`),
          pos: b.pos(p.name),
          mode: b.mode(p.name),
          swords: b.items(p.name, 'minecraft:wooden_sword'),
        }));
        b.silent(`setblock ${BRIDGE.join(' ')} minecraft:red_wool`);
        b.silent(
          `summon minecraft:item ${RED_IRON.join(' ')} {Item:{id:"minecraft:iron_ingot",count:30},Motion:[0.0d,0.0d,0.0d]}`,
        );
        r.tick = await b.send();
        red = read.find((x) => x.red.value === true)?.p;
        blue = read.find((x) => x.blue.value === true)?.p;
        r.check(
          red !== undefined && blue !== undefined,
          'the two players are not split into red and blue',
        );
        const redRead = read.find((x) => x.p === red);
        const blueRead = read.find((x) => x.p === blue);
        r.check(
          at(redRead?.pos.value ?? [], RED.spawn),
          `red sent to its island: ${redRead?.pos.value.join(' ')}`,
        );
        r.check(
          at(blueRead?.pos.value ?? [], BLUE.spawn),
          `blue sent to its island: ${blueRead?.pos.value.join(' ')}`,
        );
        for (const x of read) {
          r.equal(x.mode.value, 'survival', `${x.p.name} in the round`);
          r.equal(x.swords.value, 1, `${x.p.name}'s starter kit`);
        }
        r.mark('a round starts with its players', `${red?.name} red, ${blue?.name} blue`);
      }
      const redP = red as Player;
      const blueP = blue as Player;
      const iron = async () => {
        const b = r.batch();
        const n = r.itemsNear(
          b,
          RED_IRON[0],
          RED_IRON[1],
          RED_IRON[2],
          1.5,
          'minecraft:iron_ingot',
        );
        await b.send();
        return n.value ?? -1;
      };
      await r.within(120, "red's iron generator filling to 32", async () => (await iron()) >= 32);
      await r.waitTicks(60);
      {
        const b = r.batch();
        const n = r.itemsNear(
          b,
          RED_IRON[0],
          RED_IRON[1],
          RED_IRON[2],
          1.5,
          'minecraft:iron_ingot',
        );
        b.silent(`tp ${blueP.name} ${MIDDLE.join(' ')}`);
        r.tick = await b.send();
        r.equal(n.value, 32, "red's iron 3 seconds after reaching its cap");
      }
      await r.kill(redP.name, blueP.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const waiting = b.has(blueP.name, game.tag('team_base.waiting'));
        const inRound = b.has(blueP.name, game.tag('in'));
        const mode = b.mode(blueP.name);
        r.tick = await b.send();
        r.check(waiting.value === true, 'blue is not waiting to come back');
        r.check(inRound.value === true, 'blue is out with its bed standing');
        r.equal(mode.value, 'spectator', 'blue while waiting');
        r.check(
          await r.hears(blueP, 'You come back at your base in 5 seconds.'),
          `no line for the wait: ${JSON.stringify(blueP.bot.chat)}`,
        );
        blueP.bot.respawn();
      }
      await r.within(140, 'blue back at its island', async () => {
        const b = r.batch();
        const waiting = b.has(blueP.name, game.tag('team_base.waiting'));
        await b.send();
        return waiting.value === false;
      });
      {
        const b = r.batch();
        const mode = b.mode(blueP.name);
        const pos = b.pos(blueP.name);
        const swords = b.items(blueP.name, 'minecraft:wooden_sword');
        b.silent(`tp ${redP.name} ${BLUE.spawn.join(' ')}`);
        r.tick = await b.send();
        r.equal(mode.value, 'survival', 'blue back in the round');
        r.check(at(pos.value, BLUE.spawn), `blue back at its island: ${pos.value.join(' ')}`);
        r.equal(swords.value, 1, "blue's kit after respawning");
      }
      // Red breaks blue's bed by hand: a bed takes 6 ticks; 10 are held.
      await r.mine(redP, BLUE.bedFoot, 10);
      {
        const [x, y, z] = BLUE.bedFoot as [number, number, number];
        const b = r.batch();
        const sides = [
          [x + 1, y, z],
          [x - 1, y, z],
          [x, y, z + 1],
          [x, y, z - 1],
        ].map((p) => b.test(bed(p)));
        const foot = b.test(bed(BLUE.bedFoot));
        r.tick = await b.send();
        for (const side of sides) r.check(side.value === false, "half of blue's bed is left");
        r.check(
          foot.value === false,
          "red could not break blue's bed (blue's bed stands after breaking)",
        );
      }
      await r.within(
        30,
        "the game seeing blue's bed broken",
        async () => (await r.holder(game, 'bed.1')) === 0,
      );
      r.check(
        await r.hears(redP, "Blue's bed was broken: its players no longer come back."),
        `no line for the broken bed: ${JSON.stringify(redP.bot.chat)}`,
      );
      r.tick = await r.now();
      await r.kill(redP.name, blueP.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const out = b.has(blueP.name, game.tag('out'));
        const waiting = b.has(blueP.name, game.tag('team_base.waiting'));
        const state = b.score(game.holder('state'), game.objective);
        const redWon = b.has(redP.name, game.tag('winner'));
        const blueWon = b.has(blueP.name, game.tag('winner'));
        r.tick = await b.send();
        r.check(out.value === true, 'blue is not out with its bed broken');
        r.check(waiting.value === false, 'blue waits to come back with no bed');
        r.equal(state.value, ENDING, 'the round with one team left');
        r.check(redWon.value === true, 'red did not win');
        r.check(blueWon.value === false, 'blue won');
        r.check(
          (await r.chatOf(redP)).some(
            (line) => line.endsWith(' won the round of Bed Wars!') && line.includes(redP.name),
          ),
          `no winner's line: ${JSON.stringify(redP.bot.chat)}`,
        );
        r.mark('the win condition ends it', 'red the last team');
        blueP.bot.respawn();
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const read = players.map((p) => ({
          p,
          pos: b.pos(p.name),
          mode: b.mode(p.name),
          team: b.test(`entity @a[name=${p.name},team=]`),
        }));
        const beds = [b.test(bed(BLUE.bedFoot)), b.test(bed(RED.bedFoot))];
        const bridge = b.test(`block ${BRIDGE.join(' ')} minecraft:air`);
        const n = r.itemsNear(
          b,
          RED_IRON[0],
          RED_IRON[1],
          RED_IRON[2],
          1.5,
          'minecraft:iron_ingot',
        );
        b.silent(r.setHolder(game, 'state', WAITING));
        r.tick = await b.send();
        for (const x of read) {
          r.check(
            at(x.pos.value, LOBBY),
            `${x.p.name} back in the lobby: ${x.pos.value.join(' ')}`,
          );
          r.equal(x.mode.value, 'adventure', `${x.p.name} back in the lobby`);
          r.check(x.team.value === true, `${x.p.name} is still on a team`);
        }
        r.check(
          beds.every((x) => x.value === true),
          'the beds were not placed again',
        );
        r.check(bridge.value === true, "red's bridge after the islands were placed again");
        r.equal(n.value, 0, "red's iron after the islands were placed again");
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function bedWars(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(ctx, rows, 'bedWarsABrokenBedStopsRespawnsAndTheLastTeamWins', MILESTONES, round);
  await tickTime(ctx, rows, 'bedWarsTickCost', BED_WARS, 'bwc', undefined);
  return rows;
}
