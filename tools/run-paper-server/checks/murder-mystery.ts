/**
 * Murder mystery on Paper (B790): `murderMysteryTheMurderersDeathByAnArrowEndsTheRoundQuietly`,
 * `murderMysteryStoryStepsGoInOrderAndAPlacedChainRuns` (the GameTest's story environment changes
 * no rule: here it is a second test on the same server once the first has handed the world back)
 * and the tick time reading that replaces `murderMysteryTickCost`, replayed by stand-in players
 * and console commands (see `round.ts`).
 *
 * A stand-in's client is sent chat as text components: a death or advancement message reaches it
 * as its translation key (`death.attack.player(...)`, `chat.type.advancement.task(...)`), so the
 * quiet ending is checked for those keys as well as the English words the GameTest looks for.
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

export const MURDER_MYSTERY = new Game('msm_sample_murder_mystery', 'murder_mystery');

const ROLE_TITLES = ['Murderer', 'Detective', 'Innocent'];
/** What a death or advancement message is, in English and as the keys a client is sent. */
const LOUD = [' was slain by ', ' was shot by ', ' has made the advancement ', ' died'];
const LOUD_KEY = /^(?:death\.|chat\.type\.advancement)/;

async function quietRound(r: Round): Promise<void> {
  const game = MURDER_MYSTERY;
  await gameLoads(r, game);
  const players = await r.standIns('mm', 'amy', 'ben', 'cat', 'dan');
  r.tick = await r.now();
  await r.loadArena();
  let murderer: Player | undefined;
  let detective: Player | undefined;
  const innocents: Player[] = [];
  await handingBack(
    r,
    game,
    async () => {
      await r.shortenCountdown(game);
      await r.untilState(game, PLAYING, 40);
      await r.within(5, "every player's title", async () => {
        await r.now();
        await r.sync(...players);
        return players.every((p) => p.bot.titles.length > 0);
      });
      {
        const b = r.batch();
        const roles = players.map((p) => ({
          p,
          murderer: b.has(p.name, game.tag('role.murderer')),
          detective: b.has(p.name, game.tag('role.detective')),
          innocent: b.has(p.name, game.tag('role.innocent')),
        }));
        const deaths = b.rule('show_death_messages');
        const advancements = b.rule('show_advancement_messages');
        const keep = b.rule('keep_inventory');
        const swords = players.map((p) => b.items(p.name, 'minecraft:iron_sword'));
        const bows = players.map((p) => b.items(p.name, 'minecraft:bow'));
        r.tick = await b.send();
        murderer = roles.find((x) => x.murderer.value === true)?.p;
        detective = roles.find((x) => x.detective.value === true)?.p;
        innocents.push(...roles.filter((x) => x.innocent.value === true).map((x) => x.p));
        r.check(
          murderer !== undefined && detective !== undefined && innocents.length === 2,
          'not one murderer, one detective and two innocents',
        );
        for (const p of players) {
          const own = p === murderer ? 'Murderer' : p === detective ? 'Detective' : 'Innocent';
          r.check(
            p.bot.titles.includes(own),
            `${p.name} was not shown ${own}: ${JSON.stringify(p.bot.titles)}`,
          );
          for (const other of ROLE_TITLES)
            r.check(other === own || !p.bot.titles.includes(other), `${p.name} was shown ${other}`);
        }
        r.equal(deaths.value, 0, 'death messages in the round');
        r.equal(advancements.value, 0, 'advancement messages in the round');
        r.equal(keep.value, 1, 'keep inventory in the round');
        r.equal(swords[players.indexOf(murderer as Player)]?.value, 1, "the murderer's knife");
        r.equal(bows[players.indexOf(detective as Player)]?.value, 1, "the detective's bow");
        r.mark(
          'a round starts with its players',
          `${murderer?.name} murderer, ${detective?.name} detective`,
        );
      }
      const killer = murderer as Player;
      const sleuth = detective as Player;
      const victim = innocents[0] as Player;
      await r.kill(killer.name, victim.name);
      await r.waitTicks(2);
      {
        const b = r.batch();
        const out = b.has(victim.name, game.tag('out'));
        const state = b.score(game.holder('state'), game.objective);
        r.tick = await b.send();
        r.check(out.value === true, 'the innocent killed is not out');
        r.equal(state.value, PLAYING, 'the round with three players in');
        victim.bot.respawn();
      }
      await r.shoot(sleuth.name, killer.name, 1000, "the detective's arrow");
      await r.within(
        10,
        "the round ending at the murderer's death",
        async () => (await r.state(game)) === ENDING,
      );
      {
        const b = r.batch();
        const won = innocents.map((p) => ({ p, won: b.has(p.name, game.tag('winner')) }));
        const sleuthWon = b.has(sleuth.name, game.tag('winner'));
        const killerWon = b.has(killer.name, game.tag('winner'));
        r.tick = await b.send();
        for (const x of won) r.check(x.won.value === true, `${x.p.name} (innocent) did not win`);
        r.check(sleuthWon.value === true, `${sleuth.name} (detective) did not win`);
        r.check(killerWon.value === false, 'the murderer won');
        for (const said of LOUD)
          r.check(!(await r.anyHears(said)), `a line with "${said}" was sent`);
        const keyed = (await r.allChat()).filter((line) => LOUD_KEY.test(line));
        r.check(
          keyed.length === 0,
          `a death or advancement message was sent: ${JSON.stringify(keyed)}`,
        );
        r.mark('the win condition ends it', "the murderer's death by the detective's arrow");
        killer.bot.respawn();
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const deaths = b.rule('show_death_messages');
        const advancements = b.rule('show_advancement_messages');
        const keep = b.rule('keep_inventory');
        b.silent(`function ${game.fn('stop')}`);
        r.tick = await b.send();
        r.equal(deaths.value, 1, 'death messages after the round');
        r.equal(advancements.value, 1, 'advancement messages after the round');
        r.equal(keep.value, 0, 'keep inventory after the round');
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

const STORY = 'msm_games/story/murder_mystery/butlers_errand';
const CELLAR = [-21.5, 101, -27.5];
const BY_THE_BUTLER = [4.5, 101, -21.5];
const CHAIN = [24, 101, -28];
const CHAIN_SETS = [
  [24, 101, -24],
  [25, 101, -24],
  [26, 101, -24],
];

/**
 * The fixture's story and command chain with one player (no round starts): the story's steps go
 * in order, the butler is talked to by a right click on his interaction, and a chain placed from
 * its template runs its three commands in order once its impulse block gets redstone.
 */
async function story(r: Round): Promise<void> {
  const game = MURDER_MYSTERY;
  const ns = game.namespace;
  const butler = `${ns}.story.murder_mystery.butlers_errand.butler`;
  await gameLoads(r, game);
  const [eve] = await r.join(['mm_eve'], () => [4.5, 101, 4.5]);
  if (eve === undefined) return;
  r.tick = await r.now();
  await r.loadArena();
  await r.untilJoined(game);
  const done = async (path: string) => {
    const b = r.batch();
    const t = b.test(`entity @a[name=${eve.name},advancements={${ns}:${STORY}/${path}=true}]`);
    await b.send();
    return t.value === true;
  };
  const tp = (at: readonly number[]) => r.act(`tp ${eve.name} ${at.join(' ')}`);
  await r.within(40, 'the butler placed', async () => {
    const b = r.batch();
    const talk = b.count(`entity @e[type=minecraft:interaction,tag=${butler}]`);
    const man = b.count(`entity @e[type=minecraft:villager,tag=${butler}]`);
    await b.send();
    return talk.value > 0 && man.value > 0;
  });
  r.check(await done('root'), 'the story did not start at the first join');
  await tp(CELLAR);
  await r.waitTicks(10);
  {
    r.check(!(await done('step/find_the_cellar')), 'the cellar counted before the butler');
    const b = r.batch();
    const candles = b.items(eve.name, 'minecraft:candle');
    b.silent(`tp ${eve.name} ${BY_THE_BUTLER.join(' ')}`);
    r.tick = await b.send();
    r.equal(candles.value, 0, "eve's candles before the butler");
  }
  const talkTo = async () => {
    const id = await r.entityFor(eve, `@e[type=minecraft:interaction,tag=${butler},limit=1]`);
    r.check(id !== undefined, "eve's client was not sent the butler's interaction");
    await r.sync(eve);
    await r.player(() => eve.bot.interact(id as number));
  };
  await talkTo();
  await r.within(5, 'the first step', () => done('step/meet_the_butler'));
  r.check(
    (await r.chatOf(eve)).includes('The cellar is to the west.'),
    `no line from the first step: ${JSON.stringify(eve.bot.chat)}`,
  );
  r.check(
    !(await done('step/back_to_the_butler')),
    'the third step was finished by the first talk',
  );
  r.check(!(await done('step/find_the_cellar')), 'the second step without the cellar');
  await tp(CELLAR);
  await r.within(10, 'the second step in the cellar', () => done('step/find_the_cellar'));
  {
    const b = r.batch();
    const candles = b.items(eve.name, 'minecraft:candle');
    b.silent(`tp ${eve.name} ${BY_THE_BUTLER.join(' ')}`);
    r.tick = await b.send();
    r.equal(candles.value, 1, 'the candle the second step gives');
  }
  const xpBefore = await (async () => {
    const b = r.batch();
    const xp = b.data(`entity ${eve.name} XpTotal`);
    await b.send();
    return Number(xp.value);
  })();
  await talkTo();
  await r.within(5, 'the third step', () => done('step/back_to_the_butler'));
  {
    const b = r.batch();
    const xp = b.data(`entity ${eve.name} XpTotal`);
    b.silent(`tp ${eve.name} 25.5 101 -26.5`);
    r.tick = await b.send();
    r.equal(Number(xp.value) - xpBefore, 10, "the third step's experience");
  }
  await r.waitTicks(5);
  {
    const b = r.batch();
    for (const pos of CHAIN_SETS) b.silent(`setblock ${pos.join(' ')} minecraft:air`);
    const placed = b.run(
      `place template ${ns}:murder_mystery/manor_lights ${CHAIN.join(' ')}`,
      /^(?:Loaded template|Placed|Failed|Invalid|Unknown|Template|Position)/,
    );
    const first = b.test(`block ${CHAIN.join(' ')} minecraft:command_block`);
    const last = b.test(
      `block ${(CHAIN[0] as number) + 2} ${CHAIN[1]} ${CHAIN[2]} minecraft:chain_command_block`,
    );
    r.tick = await b.send();
    r.check(
      /^(?:Loaded|Placed) template/.test(placed.value ?? ''),
      `the chain's template was not placed: ${placed.value}`,
    );
    r.check(first.value === true, "the chain's first block");
    r.check(last.value === true, "the chain's last block");
  }
  await r.waitTicks(5);
  await r.within(100, "the chain's chunk ticking", async () => {
    const b = r.batch();
    const loaded = b.test(`loaded ${CHAIN.join(' ')}`);
    await b.send();
    return loaded.value === true;
  });
  {
    const b = r.batch();
    const air = CHAIN_SETS.map((pos) => b.test(`block ${pos.join(' ')} minecraft:air`));
    b.silent(
      `setblock ${CHAIN[0]} ${CHAIN[1]} ${(CHAIN[2] as number) - 1} minecraft:redstone_block`,
    );
    r.tick = await b.send();
    for (const a of air) r.check(a.value === true, 'a block the chain sets before it has redstone');
  }
  await r.within(10, "the chain's last command", async () => {
    const b = r.batch();
    const t = b.test(`block ${CHAIN_SETS[2]?.join(' ')} minecraft:diamond_block`);
    await b.send();
    return t.value === true;
  });
  {
    const b = r.batch();
    const gold = b.test(`block ${CHAIN_SETS[0]?.join(' ')} minecraft:gold_block`);
    const emerald = b.test(`block ${CHAIN_SETS[1]?.join(' ')} minecraft:emerald_block`);
    b.silent('fill 24 101 -29 26 101 -24 minecraft:air');
    r.tick = await b.send();
    r.check(gold.value === true, "the chain's first command");
    r.check(emerald.value === true, "the chain's second command");
  }
}

export async function murderMystery(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'murderMysteryTheMurderersDeathByAnArrowEndsTheRoundQuietly',
    MILESTONES,
    quietRound,
  );
  await runTest(
    ctx,
    rows,
    'murderMysteryStoryStepsGoInOrderAndAPlacedChainRuns',
    ['the game loads'],
    story,
  );
  await tickTime(ctx, rows, 'murderMysteryTickCost', MURDER_MYSTERY, 'mmc', undefined);
  return rows;
}
