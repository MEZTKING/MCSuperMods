/**
 * Manhunt on Paper (B790): `manhuntTheCompassFollowsTheRunnerAndTheHuntEndsAtTheRunnersDeath` and
 * the tick time reading that replaces `manhuntTickCost` (started by `start`), replayed by
 * stand-in players and console commands (see `round.ts`).
 */
import {
  type Batch,
  begin,
  COUNTDOWN,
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
  WAITING,
} from './round.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';

export const MANHUNT = new Game('msm_sample_manhunt', 'manhunt');

/** Where the Tracker in the player's main hand points: `overworld 20 100 30`, or `undefined`. */
export function trackedProbe(b: Batch, player: string, slot: number): Ref<string | undefined> {
  const path = `Inventory[{Slot:${slot}b}].components."minecraft:lodestone_tracker".target`;
  const pos = b.data(`entity ${player} ${path}.pos`);
  const dimension = b.data(`entity ${player} ${path}.dimension`);
  const ref: Ref<string | undefined> = { value: undefined };
  b.after(() => {
    const xyz = [...(pos.value ?? '').matchAll(/-?\d+/g)].map((m) => m[0]);
    const dim = /"([^"]+)"/.exec(dimension.value ?? '')?.[1];
    ref.value = xyz.length === 3 && dim !== undefined ? `${dim} ${xyz.join(' ')}` : undefined;
  });
  return ref;
}

/**
 * Two players. An operator's `start` begins the countdown (cut short); one player is the runner,
 * the other a hunter, held still for the head start with the Tracker, which points at the runner
 * and turns to each new place within a second. The head start ends; the hunter kills the runner
 * and the hunters win; after the ending everyone stays where they are with the round's tags gone.
 */
async function round(r: Round): Promise<void> {
  const game = MANHUNT;
  const tracker = `minecraft:compass[minecraft:custom_data~{msm_tracker_${game.namespace}:1b}]`;
  await gameLoads(r, game);
  const players = await r.join(['mh_amy', 'mh_ben'], (i) => [4.5 + 2 * i, 100, 4.5]);
  r.tick = await r.now();
  await r.loadArena();
  let runner: Player | undefined;
  let hunter: Player | undefined;
  await handingBack(
    r,
    game,
    async () => {
      {
        const b = r.batch();
        const before = b.score(game.holder('state'), game.objective);
        b.run(`function ${game.fn('start')}`);
        const after = b.score(game.holder('state'), game.objective);
        b.run(r.setHolder(game, 'time', 1));
        r.tick = await b.send();
        r.equal(before.value, WAITING, 'the hunt before its start');
        r.equal(after.value, COUNTDOWN, 'the hunt after its start');
      }
      await r.untilState(game, PLAYING, 40);
      let slot = 0;
      {
        const b = r.batch();
        const roles = players.map((p) => ({
          p,
          runner: b.has(p.name, game.tag('role.runner')),
          hunter: b.has(p.name, game.tag('role.hunter')),
        }));
        const slots = players.map((p) => b.data(`entity ${p.name} SelectedItemSlot`));
        await b.send();
        runner = roles.find((x) => x.runner.value === true)?.p;
        hunter = roles.find((x) => x.runner.value !== true && x.hunter.value === true)?.p;
        r.check(
          runner !== undefined && hunter !== undefined && runner !== hunter,
          'not one runner and one hunter',
        );
        slot = Number(slots[players.indexOf(hunter as Player)]?.value ?? 0);
      }
      const run = runner as Player;
      const hunt = hunter as Player;
      {
        const b = r.batch();
        const runnerTeam = b.test(
          `entity @a[name=${run.name},team=${game.namespace}.manhunt.runner]`,
        );
        const hunterTeam = b.test(
          `entity @a[name=${hunt.name},team=${game.namespace}.manhunt.hunters]`,
        );
        const held = b.has(hunt.name, game.tag('held'));
        const speed = b.attribute(hunt.name, 'minecraft:movement_speed');
        const holds = b.test(`items entity ${hunt.name} weapon.mainhand ${tracker}`);
        const runnerHas = b.test(`items entity ${run.name} container.* ${tracker}`);
        b.run(`tp ${run.name} 20.5 100 30.5`);
        r.tick = await b.send();
        r.check(runnerTeam.value === true, "the runner's team");
        r.check(hunterTeam.value === true, "the hunter's team");
        r.check(held.value === true, 'the hunter is not held for the head start');
        r.equal(speed.value, 0, "the held hunter's speed");
        r.check(holds.value === true, 'the hunter does not hold the Tracker');
        r.check(runnerHas.value === false, 'the runner has a Tracker');
        r.mark('a round starts with its players', `${run.name} runs, ${hunt.name} hunts`);
      }
      const pointsAt = async (where: string) => {
        const b = r.batch();
        const t = trackedProbe(b, hunt.name, slot);
        await b.send();
        return t.value === `minecraft:overworld ${where}`;
      };
      await r.within(30, 'the Tracker pointing at the runner at 20 100 30', () =>
        pointsAt('20 100 30'),
      );
      await r.act(`tp ${run.name} -15.5 110 40.5`);
      await r.within(30, 'the Tracker turning to the runner at -16 110 40', () =>
        pointsAt('-16 110 40'),
      );
      await r.act(r.setHolder(game, 'head_start', 1));
      await r.within(30, "the head start's end", async () => {
        const b = r.batch();
        const held = b.has(hunt.name, game.tag('held'));
        await b.send();
        return held.value === false;
      });
      let hunterAt: number[] = [];
      {
        const b = r.batch();
        const speed = b.attribute(hunt.name, 'minecraft:movement_speed');
        const at = b.pos(hunt.name);
        r.tick = await b.send();
        r.check((speed.value ?? 0) > 0, 'the hunter is still held');
        r.check(
          await r.hears(hunt, 'Go! Hunters can move.'),
          `no line for the head start's end: ${JSON.stringify(hunt.bot.chat)}`,
        );
        hunterAt = at.value;
      }
      await r.kill(hunt.name, run.name);
      await r.waitTicks(1);
      {
        const b = r.batch();
        const state = b.score(game.holder('state'), game.objective);
        const hunterWon = b.has(hunt.name, game.tag('winner'));
        const runnerWon = b.has(run.name, game.tag('winner'));
        r.tick = await b.send();
        r.equal(state.value, ENDING, "the hunt after the runner's death");
        r.check(hunterWon.value === true, 'the hunter did not win');
        r.check(runnerWon.value === false, 'the runner won by dying');
        r.check(
          (await r.chatOf(hunt)).some(
            (line) => line.endsWith(' won the round of Manhunt!') && line.includes(hunt.name),
          ),
          `no winner's line: ${JSON.stringify(hunt.bot.chat)}`,
        );
        r.mark('the win condition ends it', "the runner's death");
        run.bot.respawn();
      }
      await r.untilState(game, WAITING, 140);
      {
        const b = r.batch();
        const tags = players.map((p) => ({
          p,
          in: b.has(p.name, game.tag('in')),
          player: b.has(p.name, game.tag('player')),
        }));
        const at = b.pos(hunt.name);
        r.tick = await b.send();
        for (const x of tags)
          r.check(
            x.in.value === false && x.player.value === false,
            `${x.p.name} keeps the round's tags`,
          );
        r.check(
          at.value.length === 3 &&
            at.value.every((v, i) => Math.abs(v - (hunterAt[i] ?? Number.NaN)) < 0.01),
          `the hunter stays where they are: ${hunt.name} at ${at.value.join(' ')}, not ${hunterAt.join(' ')}`,
        );
      }
      await r.leaveAll();
    },
    () => r.untilJoined(game),
  );
}

export async function manhunt(ctx: CheckContext): Promise<Row[]> {
  const rows: Row[] = [];
  await begin(ctx);
  await runTest(
    ctx,
    rows,
    'manhuntTheCompassFollowsTheRunnerAndTheHuntEndsAtTheRunnersDeath',
    MILESTONES,
    round,
  );
  await tickTime(ctx, rows, 'manhuntTickCost', MANHUNT, 'mhc', `function ${MANHUNT.fn('start')}`);
  return rows;
}
