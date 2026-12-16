/**
 * The round scripts of the four batch 1 types (B728, ADR 0132 D10; batch 2's in their briefs' tests): each plays to a win in
 * `@msm/sim` from the real lowered files of a game of its type, on both targets, with the lines
 * the mock-up shows ("Alex took a heart from Sam."). The games are hand-written here as the
 * types' starters will make them (B733); the scripts read their numbers and places from them.
 */
import type { Element, Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  BED_WARS_ROUND,
  cornerFor,
  LIFESTEAL_ROUND,
  MANHUNT_ROUND,
  playRoundHeadless,
  ROUND_SCRIPTS,
  type RoundScript,
  roundFactsOf,
  roundScriptFor,
  SPLEEF_ROUND,
} from '../../../src/renderer/src/gamehub/rounds';
import * as buildBattle from '../../../src/renderer/src/gamehub/rounds/build-battle';
import * as captureTheFlag from '../../../src/renderer/src/gamehub/rounds/capture-the-flag';
import * as duels from '../../../src/renderer/src/gamehub/rounds/duels';
import * as hideAndSeek from '../../../src/renderer/src/gamehub/rounds/hide-and-seek';
import * as kingOfTheHill from '../../../src/renderer/src/gamehub/rounds/king-of-the-hill';
import * as mainLobby from '../../../src/renderer/src/gamehub/rounds/main-lobby';
import * as murderMystery from '../../../src/renderer/src/gamehub/rounds/murder-mystery';
import * as oneBlock from '../../../src/renderer/src/gamehub/rounds/one-block';
import * as parkour from '../../../src/renderer/src/gamehub/rounds/parkour';
import * as prison from '../../../src/renderer/src/gamehub/rounds/prison';
import * as skyBattles from '../../../src/renderer/src/gamehub/rounds/sky-battles';
import * as skyblock from '../../../src/renderer/src/gamehub/rounds/skyblock';
import * as survivalGames from '../../../src/renderer/src/gamehub/rounds/survival-games';
import * as tntRun from '../../../src/renderer/src/gamehub/rounds/tnt-run';
import * as uhc from '../../../src/renderer/src/gamehub/rounds/uhc';
import { BED_STATES, BED_WARS, LIFESTEAL, lowered, MANHUNT, SPLEEF } from './round-support';

/** A round file's script with whether its file lists it. */
const listedOf = (module: object): readonly [RoundScript, boolean] => {
  const values = Object.values(module) as unknown[];
  const script = values.find(
    (value): value is RoundScript =>
      typeof value === 'object' && value !== null && 'steps' in value,
  );
  const listed = values.find((value): value is boolean => typeof value === 'boolean');
  if (script === undefined) throw new Error('a round file without a script');
  return [script, listed === true] as const;
};

/** Batch 2's round files: each script with whether its file lists it. */
const BATCH_2: readonly (readonly [RoundScript, boolean])[] = [
  skyBattles,
  survivalGames,
  uhc,
  tntRun,
  parkour,
  murderMystery,
  hideAndSeek,
  buildBattle,
].map(listedOf);

/** Batch 3's round files and the main lobby's (B881's stubs; listed by B884 to B889). */
const BATCH_3: readonly (readonly [RoundScript, boolean])[] = [
  captureTheFlag,
  kingOfTheHill,
  duels,
  skyblock,
  oneBlock,
  prison,
  mainLobby,
].map(listedOf);

async function playType(script: RoundScript, elements: readonly Element[], target: Target) {
  const source = new LocalWorldSource({
    files: await lowered(elements, target),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
    vanillaBlockstates: BED_STATES,
  });
  const facts = roundFactsOf(elements);
  if (facts === undefined) throw new Error('no game');
  return { source, run: playRoundHeadless(source, script, facts) };
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'round scripts on %s',
  (_id, target) => {
    // A game whose kill pairs or menus need the target's data forms (ADR 0132; none on an older
    // target, ADR 0158 D9).
    it.runIf(target.dataForms !== undefined)(
      'Lifesteal: hearts move from the loser to the winner until one is left',
      async () => {
        const { run } = await playType(LIFESTEAL_ROUND, LIFESTEAL, target);
        expect(run.won).toBe(true);
        expect(run.lines).toContain('Kai took a heart from Alex.');
        expect(run.lines).toContain('Alex took a heart from Sam.');
        expect(run.lines).toContain('Sam has no hearts left.');
        expect(run.winners).toEqual(['Alex']);
        expect(run.lines).toContain('Alex won the round of Lifesteal!');
      },
    );

    it('Manhunt: the runner gets away, a hunter follows and catches them', async () => {
      const { source, run } = await playType(MANHUNT_ROUND, MANHUNT, target);
      expect(run.won).toBe(true);
      const runner = ['Alex', 'Sam', 'Kai'].find((name) =>
        source.functions.state.tags.get(name)?.has('demo.game.manhunt.role.runner'),
      );
      expect(run.winners).toHaveLength(2);
      expect(run.winners).not.toContain(runner);
      expect(run.lines.some((line) => line.endsWith('won the round of Manhunt!'))).toBe(true);
    });

    it('Bed Wars-style: a bed brings a player back until it is broken; the last team wins', async () => {
      const { run } = await playType(BED_WARS_ROUND, BED_WARS, target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('Sam was slain by Alex');
      expect(run.lines).toContain('Alex was slain by Sam');
      expect(run.winners).toEqual(['Sam']);
      expect(run.lines).toContain('Sam won the round of Bed battle!');
    });

    it('Spleef: the floor goes from under the others; the last one up wins', async () => {
      const { run } = await playType(SPLEEF_ROUND, SPLEEF, target);
      expect(run.won).toBe(true);
      expect(run.lines).toContain('Sam fell out.');
      expect(run.lines).toContain('Alex fell out.');
      expect(run.winners).toEqual(['Kai']);
      expect(run.lines).toContain('Kai won the round of Spleef!');
    });
  },
);

describe('the round script registry', () => {
  it('has a script per batch 1 type and per listed batch 2 type, found by the game type', () => {
    // Batch 2's types are registered as their briefs list them (B746: Sky battles, Survival
    // games and UHC; B747: TNT run, Parkour and Murder mystery; B748: Hide and seek and Build
    // battle); the next test checks the rest stay out. Batch 3's types and the main lobby are
    // checked by `batch3-stubs.test.ts` (registered once their briefs fill them, B884 on).
    const batch3 = new Set(BATCH_3.map(([script]) => script.starter));
    expect(
      Object.keys(ROUND_SCRIPTS)
        .filter((starter) => !batch3.has(starter))
        .sort(),
    ).toEqual(
      [
        'bed-wars',
        'lifesteal',
        'manhunt',
        'spleef',
        // Batch 3's are left out above and checked in `batch3-stubs.test.ts`.
        ...BATCH_2.filter(([, listed]) => listed).map(([script]) => script.starter),
      ].sort(),
    );
    expect(roundScriptFor('bed_wars')).toBe(BED_WARS_ROUND);
    expect(roundScriptFor('sky_battles')).toBe(skyBattles.SKY_BATTLES_ROUND);
    expect(roundScriptFor('hide_and_seek')).toBe(hideAndSeek.HIDE_AND_SEEK_ROUND);
    expect(roundScriptFor('tnt_run')).toBe(tntRun.TNT_RUN_ROUND);
  });

  it("keeps batch 2's rounds out until their files list them (B741)", () => {
    for (const [script, listed] of BATCH_2) {
      expect(script.type).toBe(script.starter.replaceAll('-', '_'));
      expect(ROUND_SCRIPTS[script.starter], script.type).toBe(listed ? script : undefined);
      expect(roundScriptFor(script.type)).toBe(listed ? script : undefined);
      // A listed round has its players and steps; an unlisted one is still B741's stub.
      expect(script.players.length > 0, script.type).toBe(listed);
    }
    expect(BATCH_2.filter(([, listed]) => listed).map(([script]) => script.starter)).toEqual(
      expect.arrayContaining([
        'sky-battles',
        'survival-games',
        'uhc',
        'hide-and-seek',
        'build-battle',
        'tnt-run',
        'parkour',
        'murder-mystery',
      ]),
    );
  });

  it('fits a game’s places in the test area', () => {
    expect(
      cornerFor([
        [0, 64, 0],
        [15, 64, 15],
      ]),
    ).toEqual({ x: -16, y: 52, z: -16 });
    expect(cornerFor([])).toEqual({ x: 0, y: 0, z: 0 });
  });
});
