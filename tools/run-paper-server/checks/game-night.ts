/**
 * The game night on Paper (B790): three games behind one main lobby.
 * `gameNightAGameChosenByItsPadPlaysWhileTheOthersAreHeldAndEveryoneComesBack` and the tick time
 * reading that replaces `gameNightTickCost` (on the fixture's game night jar), and
 * `menuNightASecondGameIsChosenByTheMenuAndEveryoneComesBack` (on its menu jar), replayed by
 * stand-in players and console commands (see `round.ts`).
 */
import { onTeam } from './capture-the-flag.ts';
import {
  type Batch,
  begin,
  COUNTDOWN,
  close,
  ENDING,
  Game,
  gameLoads,
  handingBack,
  MILESTONES,
  PLAYING,
  type Player,
  type Ref,
  type Round,
  runTest,
  tickTime,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

const NAMESPACE = 'msm_sample_game_night';
export const NIGHT_LOBBY = new Game(NAMESPACE, 'game_night');
export const NIGHT_SPLEEF = new Game(NAMESPACE, 'spleef');
export const NIGHT_HILL = new Game(NAMESPACE, 'king_of_the_hill');
export const NIGHT_DUELS = new Game(NAMESPACE, 'duels');
const GAMES = [NIGHT_SPLEEF, NIGHT_HILL, NIGHT_DUELS];

/** The main lobby's spawn on its hall, and where a player stands on each game's pad. */
const HALL = [0.5, 101, 44.5];
const PADS = [
  [-4.5, 101, 37.5],
  [0.5, 101, 37.5],
  [5.5, 101, 37.5],
];
/** Spleef's balcony and King of the hill's lobby (48 blocks east, on its field). */
const SPLEEF_LOBBY = [0.5, 103, -15.5];
const HILL_LOBBY = [48.5, 102, 0.5];

/** Whether each held game is doing nothing: not chosen, and neither counting down nor playing. */
function heldIn(b: Batch, games: readonly Game[]): Ref<boolean[]> {
  const read = games.map((g) => ({
    chosen: b.score(g.holder('chosen'), g.objective),
    state: b.score(g.holder('state'), g.objective),
  }));
  const ref: Ref<boolean[]> = { value: [] };
  b.after(() => {
    ref.value = read.map(
      (x) =>
        (x.chosen.value === undefined || x.chosen.value === 0) &&
        x.state.value !== COUNTDOWN &&
        x.state.value !== PLAYING,
    );
  });
  return ref;
}

async function held(r: Round, games: readonly Game[]): Promise<boolean[]> {
  const b = r.batch();
  const ref = heldIn(b, games);
  await b.send();
  return ref.value;
}

async function allAt(
  r: Round,
  players: readonly Player[],
  where: readonly number[],
): Promise<boolean> {
  const b = r.batch();
  const ps = players.map((p) => b.pos(p.name));
  await b.send();
  return ps.every((p) => close(p.value, where));
}

/** Waits until every player is back on the main lobby's hall with nothing chosen (`backInTheHall`). */
async function backInTheHall(r: Round, players: readonly Player[], ticks: number): Promise<void> {
  await r.within(ticks, 'everyone back in the main lobby', async () => {
    const b = r.batch();
    const chosen = b.score(NIGHT_LOBBY.holder('chosen'), NIGHT_LOBBY.objective);
    const ps = players.map((p) => b.pos(p.name));
    await b.send();
    return chosen.value === 0 && ps.every((p) => close(p.value, HALL));
  });
}

/**
 * Sends the game night back to its main lobby when another run left a game chosen (the tick time
 * reading chooses Spleef and stops it): the chosen game's `over`, as the end of its round runs it.
 */
async function nightReset(r: Round): Promise<void> {
  const chosen = await r.holder(NIGHT_LOBBY, 'chosen');
  if (chosen !== undefined && chosen > 0)
    await r.act(`function ${NAMESPACE}:msm_games/main_lobby/game_night/game/${chosen}/over`);
  else r.tick = r.observed;
}

/**
 * Two players arrive on the hall in adventure mode with the welcome, and all three games are
 * held. Both walk onto Spleef's pad: when its seconds run out Spleef is chosen, both are sent to
 * its balcony, and its round plays while the other two stay held. Ben falls out and Amy wins;
 * after the round everyone is back on the hall, Spleef is held again and nothing is chosen.
 */
async function nightRound(r: Round): Promise<void> {
  const game = NIGHT_SPLEEF;
  await gameLoads(r, game);
  const players = await r.standIns('gn', 'amy', 'ben');
  const [amy, ben] = players;
  if (amy === undefined || ben === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  await handingBack(
    r,
    game,
    async () => {
      await nightReset(r);
      await r.within(40, 'both on the hall', () => allAt(r, players, HALL));
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        const holds = heldIn(b, GAMES);
        const pad = PADS[0] as number[];
        b.silent(`tp ${amy.name} ${pad.join(' ')}`);
        b.silent(`tp ${ben.name} ${(pad[0] as number) + 1} ${pad[1]} ${pad[2]}`);
        r.tick = await b.send();
        for (const [i, p] of players.entries()) {
          r.equal(modes[i]?.value, 'adventure', `${p.name} on the hall`);
          r.check(
            await r.hears(p, 'Welcome to Game night! Walk onto a pad to choose the next game.'),
            `no welcome: ${JSON.stringify(p.bot.chat)}`,
          );
        }
        for (const [i, g] of GAMES.entries())
          r.check(holds.value[i] === true, `${g.path} is not held on the hall`);
      }
      await r.waitTicks(25);
      // The pad's ten seconds brought to their last.
      await r.act(r.setHolder(NIGHT_LOBBY, 'time', 1));
      await r.within(
        40,
        'Spleef chosen by its pad',
        async () => (await r.holder(NIGHT_LOBBY, 'chosen')) === 1,
      );
      r.check(
        await r.hears(amy, 'Next game: Spleef.'),
        `no line for the choice: ${JSON.stringify(amy.bot.chat)}`,
      );
      r.equal(await r.holder(NIGHT_SPLEEF, 'chosen'), 1, 'Spleef chosen');
      await r.within(40, "both on Spleef's balcony", () => allAt(r, players, SPLEEF_LOBBY));
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const holds = await held(r, [NIGHT_HILL, NIGHT_DUELS]);
        r.check(holds.every(Boolean), 'a game not chosen is playing');
        await r.act(`tp ${ben.name} 0.5 96 0.5`);
        r.mark('a round starts with its players', "Spleef's round chosen by its pad, both in it");
      }
      await r.within(
        20,
        "ben out and Spleef's round over",
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = b.has(amy.name, game.tag('winner'));
        r.tick = await b.send();
        r.check(won.value === true, 'amy did not win Spleef');
        const holds = await held(r, [NIGHT_HILL, NIGHT_DUELS]);
        r.check(holds.every(Boolean), "a game not chosen started at Spleef's end");
        r.mark('the win condition ends it', 'amy the last one up');
      }
      await backInTheHall(r, players, 200);
      {
        const b = r.batch();
        const modes = players.map((p) => b.mode(p.name));
        r.tick = await b.send();
        r.check(
          await r.hears(amy, 'Back in Game night.'),
          `no line for coming back: ${JSON.stringify(amy.bot.chat)}`,
        );
        for (const [i, p] of players.entries())
          r.equal(modes[i]?.value, 'adventure', `${p.name} back on the hall`);
        const holds = await held(r, GAMES);
        for (const [i, g] of GAMES.entries())
          r.check(holds[i] === true, `${g.path} is not held after the round`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

/**
 * The game night chosen by the menu: on the hall each player is given the menu item in the last
 * hotbar slot. Amy chooses that slot and uses the item: the menu dialog opens. Its King of the
 * hill button (`/trigger <ns>.msm_pick set 2`, typed as the button runs it) chooses King of the
 * hill: its field is placed 48 blocks east and both are sent there. Its round plays with Spleef
 * and Duels held; red's hundredth point wins, everyone comes back and has the menu again.
 */
async function menuRound(r: Round): Promise<void> {
  const game = NIGHT_HILL;
  await gameLoads(r, game);
  const players = await r.standIns('mn', 'amy', 'ben');
  const [amy] = players;
  if (amy === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  const haveMenu = async () => {
    const b = r.batch();
    const has = players.map((p) =>
      b.test(`items entity ${p.name} hotbar.8 minecraft:carrot_on_a_stick`),
    );
    await b.send();
    return has.every((x) => x.value === true);
  };
  let red: Player | undefined;
  await handingBack(
    r,
    game,
    async () => {
      await r.within(40, 'both on the hall', () => allAt(r, players, HALL));
      await r.within(40, 'the menu item in the last hotbar slot', haveMenu);
      const shown = amy.bot.dialogs;
      await r.sync(amy);
      await r.player(() => {
        amy.bot.select(8);
        amy.bot.useItem();
      });
      await r.within(10, 'the menu shown', async () => {
        await r.sync(amy);
        return amy.bot.dialogs > shown;
      });
      const pick = await r.playerCommand(amy, `trigger ${game.namespace}.msm_pick set 2`);
      r.check(!pick.refused, `the menu's button could not run: ${JSON.stringify(pick.lines)}`);
      await r.within(
        40,
        'King of the hill chosen by the menu',
        async () => (await r.holder(NIGHT_LOBBY, 'chosen')) === 2,
      );
      {
        r.check(
          await r.hears(amy, 'Next game: King of the hill.'),
          `no line for the choice: ${JSON.stringify(amy.bot.chat)}`,
        );
        const holds = await held(r, [NIGHT_SPLEEF, NIGHT_DUELS]);
        r.check(holds.every(Boolean), 'a game not chosen is not held');
        // Not checked, as in the Java test: the menu item taken back at the choice (B891's report).
      }
      const below = [
        Math.floor(HILL_LOBBY[0] as number),
        Math.floor(HILL_LOBBY[1] as number) - 1,
        Math.floor(HILL_LOBBY[2] as number),
      ];
      await r.within(60, "King of the hill's field placed", async () => {
        const b = r.batch();
        const air = b.test(`block ${below.join(' ')} #minecraft:air`);
        await b.send();
        return air.value === false;
      });
      await r.within(40, "both in King of the hill's lobby", () => allAt(r, players, HILL_LOBBY));
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      {
        const holds = await held(r, [NIGHT_SPLEEF, NIGHT_DUELS]);
        r.check(holds.every(Boolean), 'a game not chosen is playing');
        red = await onTeam(r, game, players, 'red');
        r.check(red !== undefined, 'nobody on red');
        const redP = red as Player;
        await r.act(
          `scoreboard players set ${redP.name} ${game.namespace}.king_of_the_hill.points 99`,
          `tp ${redP.name} 48.5 101 0.5`,
        );
        r.mark(
          'a round starts with its players',
          `King of the hill's round chosen by the menu, ${redP.name} red`,
        );
      }
      await r.within(
        60,
        "red's hundredth point winning the round",
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = b.has((red as Player).name, game.tag('winner'));
        r.tick = await b.send();
        r.check(won.value === true, 'red did not win');
        r.mark('the win condition ends it', "red's hundredth point");
      }
      await backInTheHall(r, players, 200);
      await r.within(40, 'the menu item given back', haveMenu);
      {
        const holds = await held(r, GAMES);
        for (const [i, g] of GAMES.entries())
          r.check(holds[i] === true, `${g.path} is not held after the round`);
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function gameNight(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'gameNightAGameChosenByItsPadPlaysWhileTheOthersAreHeldAndEveryoneComesBack',
    MILESTONES,
    nightRound,
  );
  await tickTime(
    ctx,
    rows,
    'gameNightTickCost',
    NIGHT_SPLEEF,
    'gnc',
    `function ${NAMESPACE}:msm_games/main_lobby/game_night/game/1/choose`,
  );
  return rows;
}

export async function menuNight(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'menuNightASecondGameIsChosenByTheMenuAndEveryoneComesBack',
    MILESTONES,
    menuRound,
  );
  return rows;
}
