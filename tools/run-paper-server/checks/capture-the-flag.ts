/**
 * Capture the flag on Paper (B790):
 * `captureTheFlagAFlagIsTakenDroppedSentHomeAndCapturedOnlyWithTheOwnFlagHome` and the tick time
 * reading that replaces `captureTheFlagTickCost`, replayed by stand-in players and console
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
  type Player,
  type Round,
  runTest,
  tickTime,
  WAITING,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const CAPTURE_THE_FLAG = new Game('msm_sample_capture_the_flag', 'capture_the_flag');

/** Where the fixture's flags stand: red's in the west base, blue's in the east. */
const RED_FLAG = [-15, 101, 0];
const BLUE_FLAG = [15, 101, 0];
/** A place inside each base, away from its flag and its spawn. */
const IN_RED = [-13.5, 101, 3.5];
const IN_BLUE = [13.5, 101, 3.5];
const FLAG_BLOCKS = ['minecraft:red_banner', 'minecraft:blue_banner', 'minecraft:air'];

/** The player of `players` on the team `colour`, or `undefined` (`onTeam`). */
export async function onTeam(
  r: Round,
  game: Game,
  players: readonly Player[],
  colour: string,
): Promise<Player | undefined> {
  const b = r.batch();
  const refs = players.map((p) =>
    b.test(`entity @a[name=${p.name},team=${game.namespace}.${game.path}.${colour}]`),
  );
  await b.send();
  return players[refs.findIndex((x) => x.value === true)];
}

/**
 * Two players, one a team. The round starts with both banners at home. Blue walks into red's
 * base and takes red's flag: the banner leaves its stand, blue wears it and glows, and everyone
 * is told. Red kills blue in the middle: the flag is dropped there; with its 15 seconds brought
 * to the last tick it goes home. Red takes blue's flag and blue takes red's again; red carries
 * blue's flag into red's own base but scores nothing while red's own flag is away. Red kills blue
 * there: red's dropped flag is touched home and the capture counts; red's third capture wins.
 */
async function round(r: Round): Promise<void> {
  const game = CAPTURE_THE_FLAG;
  const captures = `${game.namespace}.capture_the_flag.captures`;
  const flagScore = `${game.namespace}.msm_flag`;
  await gameLoads(r, game);
  const players = await r.standIns('cf', 'amy', 'ben');
  r.tick = await r.now();
  await r.loadArena();
  const carries = async (p: Player, tag: string) => {
    const b = r.batch();
    const has = b.has(p.name, game.tag(tag));
    await b.send();
    return has.value === true;
  };
  const endsWith = async (p: Player, text: string) =>
    (await r.chatOf(p)).some((line) => line.endsWith(text));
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
      {
        const b = r.batch();
        const redFlag = b.blockOf(RED_FLAG, FLAG_BLOCKS);
        const blueFlag = b.blockOf(BLUE_FLAG, FLAG_BLOCKS);
        b.silent(`tp ${blueP.name} ${IN_RED.join(' ')}`);
        r.tick = await b.send();
        r.equal(redFlag.value, 'minecraft:red_banner', "red's flag at the start");
        r.equal(blueFlag.value, 'minecraft:blue_banner', "blue's flag at the start");
        r.mark('a round starts with its players', `${redP.name} red, ${blueP.name} blue`);
      }
      await r.within(20, "blue taking red's flag", () => carries(blueP, 'flag.carry.0'));
      {
        const b = r.batch();
        const stand = b.blockOf(RED_FLAG, FLAG_BLOCKS);
        const wears = b.test(`items entity ${blueP.name} armor.head minecraft:red_banner`);
        const glows = b.test(
          `entity @a[name=${blueP.name},nbt={active_effects:[{id:"minecraft:glowing"}]}]`,
        );
        // Red stands more than 1.5 blocks from where the flag will drop, or red would touch it home at once.
        b.silent(`tp ${blueP.name} 0.5 101 6.5`);
        b.silent(`tp ${redP.name} 6.5 101 6.5`);
        r.tick = await b.send();
        r.equal(stand.value, 'minecraft:air', "red's flag stand while carried");
        r.check(wears.value === true, "blue does not wear red's flag");
        r.check(glows.value === true, 'the carrier does not glow');
        r.check(
          await endsWith(redP, `${blueP.name} took the Red flag.`),
          `no line for the flag taken: ${JSON.stringify(redP.bot.chat)}`,
        );
      }
      await r.kill(redP.name, blueP.name);
      await r.within(5, "red's flag dropped", async () => (await r.holder(game, 'flag.0')) === 2);
      {
        const b = r.batch();
        const carrier = b.has(blueP.name, game.tag('flag.carrier'));
        const markers = b.count(`entity @e[tag=${game.tag('flag.drop.0')}]`);
        const stand = b.blockOf(RED_FLAG, FLAG_BLOCKS);
        // The flag's 15 seconds (300 ticks) brought to their last tick.
        b.silent(`scoreboard players set @e[tag=${game.tag('flag.drop.0')}] ${flagScore} 299`);
        r.tick = await b.send();
        r.check(carrier.value === false, 'the dead carrier still carries the flag');
        r.check(
          await endsWith(redP, `${blueP.name} dropped the Red flag.`),
          `no line for the flag dropped: ${JSON.stringify(redP.bot.chat)}`,
        );
        r.equal(markers.value, 1, "the dropped flag's marker");
        r.equal(stand.value, 'minecraft:air', "red's flag stand while the flag is dropped");
        blueP.bot.respawn();
      }
      await r.within(5, "red's dropped flag home after its seconds", async () => {
        const b = r.batch();
        const stand = b.blockOf(RED_FLAG, FLAG_BLOCKS);
        await b.send();
        return stand.value === 'minecraft:red_banner';
      });
      {
        const b = r.batch();
        const flag = b.score(game.holder('flag.0'), game.objective);
        const markers = b.count(`entity @e[tag=${game.tag('flag.drop.0')}]`);
        r.tick = await b.send();
        r.equal(flag.value, 0, "red's flag at home");
        r.check(
          await r.hears(redP, 'The Red flag is back at its base.'),
          `no line for the flag home: ${JSON.stringify(redP.bot.chat)}`,
        );
        r.equal(markers.value, 0, "the dropped flag's marker is left");
      }
      await r.within(120, 'blue back at its base', async () => {
        const b = r.batch();
        const waiting = b.has(blueP.name, game.tag('team_base.waiting'));
        const mode = b.mode(blueP.name);
        await b.send();
        return waiting.value === false && mode.value === 'survival';
      });
      await r.act(`tp ${redP.name} ${IN_BLUE.join(' ')}`);
      await r.within(20, "red taking blue's flag", () => carries(redP, 'flag.carry.1'));
      await r.act(`tp ${blueP.name} ${IN_RED.join(' ')}`);
      await r.within(20, "blue taking red's flag again", () => carries(blueP, 'flag.carry.0'));
      await r.act(`tp ${redP.name} ${IN_RED.join(' ')}`);
      await r.waitTicks(30);
      {
        const b = r.batch();
        const carry = b.has(redP.name, game.tag('flag.carry.1'));
        const none = b.score(redP.name, captures);
        const flag = b.score(game.holder('flag.1'), game.objective);
        // Two captures already: this one is the third and wins.
        b.silent(`scoreboard players set ${redP.name} ${captures} 2`);
        r.tick = await b.send();
        r.check(carry.value === true, "red's carry ended with red's own flag away");
        r.check(
          none.value === undefined || none.value === 0,
          `a capture counted with red's own flag away: ${none.value}`,
        );
        r.equal(flag.value, 1, "blue's flag still carried");
      }
      await r.kill(redP.name, blueP.name);
      await r.untilState(game, ENDING, 40);
      {
        const b = r.batch();
        const n = b.score(redP.name, captures);
        const redWon = b.has(redP.name, game.tag('winner'));
        const blueWon = b.has(blueP.name, game.tag('winner'));
        const blueFlag = b.blockOf(BLUE_FLAG, FLAG_BLOCKS);
        r.tick = await b.send();
        r.equal(n.value, 3, "red's captures");
        r.check(
          await endsWith(redP, `${redP.name} captured the Blue flag.`),
          `no line for the capture: ${JSON.stringify(redP.bot.chat)}`,
        );
        r.check(
          await r.hears(redP, 'The Red flag is back at its base.'),
          "no line for red's flag touched home",
        );
        r.check(redWon.value === true, 'red did not win');
        r.check(blueWon.value === false, 'blue won');
        r.equal(blueFlag.value, 'minecraft:blue_banner', "blue's flag back on its stand");
        r.mark('the win condition ends it', "red's third capture");
        blueP.bot.respawn();
      }
      await r.untilState(game, WAITING, 200);
      {
        const b = r.batch();
        const carriers = players.map((p) => ({ p, has: b.has(p.name, game.tag('flag.carrier')) }));
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        for (const x of carriers)
          r.check(x.has.value === false, `${x.p.name} still carries a flag after the round`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function captureTheFlag(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'captureTheFlagAFlagIsTakenDroppedSentHomeAndCapturedOnlyWithTheOwnFlagHome',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'captureTheFlagTickCost', CAPTURE_THE_FLAG, 'cfc', undefined);
  return rows;
}
