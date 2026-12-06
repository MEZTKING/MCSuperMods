/**
 * Duels's practice round and match (ADR 0132 D10; B885). Ann and Sam wait on the balcony; when
 * the countdown starts the game opens its kit menu, Ann picks the second kit (the bow in the
 * starter) and Sam picks nothing, so the game gives Sam the default kit. The round starts, Cid
 * comes to watch, and Ann knocks Sam out: Ann wins the first round. {@link DUELS_ROUND} is that
 * first round (the runner, `run.ts`, stops at a round's ending, so **Watch a round** shows it);
 * {@link playDuelMatch} goes on with the match on the same world: in round 2 Sam knocks Ann out,
 * in round 3 Ann knocks Sam out again, and Ann wins the match 2 to 1. Cid, who came late, is not
 * in the match: its two players stay until it is over.
 *
 * B889: {@link DUELS_ROUND} also gives the later rounds' steps (`laterRound`), so the runner's
 * match mode (`RoundPlayer` with `match`, as **Watch a round** plays it) goes on to the match's
 * end on its own.
 *
 * The match's own words are read back from what the game said (`series`'s lines: "Round 2 of 3
 * of the match", "Ann has won 1 of the 2 rounds needed.", "Ann won the match of Duels!"; and
 * `kit_choice`'s: "You will play with the Bow kit.") by {@link matchOf}, for the live views.
 */

import type { LocalWorldSource, WorldEvent } from '@msm/sim';
import {
  gameHolder,
  gameObjective,
  kitChoicesOf,
  mechanicOf,
  ROUND_STATES,
  type RoundFacts,
  type WorldPos,
} from './facts';
import { RoundPlayer, type RoundRun } from './run';
import type { RoundScript, RoundScriptStep } from './script';
import { spotsFocus } from './sky-battles';

/** Whether the round is registered: `true` since B885 lists the Duels starter. */
export const DUELS_ROUND_LISTED = true;

/** The two who play the match, and the one who comes to watch. */
const ANN = 'Ann';
const SAM = 'Sam';
const CID = 'Cid';

/** Ticks after a round starts before its knock-out, so the round is seen being played. */
const FIGHT = 60;

/** The seconds a countdown that opens the kit menu lasts (the `kit_choice` raises it). */
function countdownSeconds(facts: RoundFacts): number {
  const choose = mechanicOf(facts, 'kit_choice')?.choose_seconds;
  const least = typeof choose === 'number' ? Math.min(120, Math.max(5, Math.trunc(choose))) : 0;
  return Math.max(facts.round.countdown, mechanicOf(facts, 'kit_choice') === undefined ? 0 : least);
}

/** The balcony place `dx` along from the lobby's spawn, when the game has one. */
const besideLobby = (facts: RoundFacts, dx: number) =>
  facts.lobbySpawn === undefined
    ? {}
    : {
        at: {
          pos: [facts.lobbySpawn[0] + dx, facts.lobbySpawn[1], facts.lobbySpawn[2]] as WorldPos,
        },
      };

/** The places a headless match fits in the test area: the balcony and the two start spots. */
const duelFocus = (facts: RoundFacts): readonly WorldPos[] => spotsFocus(facts);

export const DUELS_ROUND: RoundScript = {
  type: 'duels',
  starter: 'duels',
  players: [ANN, SAM, CID],
  focus: duelFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: ANN, ...besideLobby(facts, 0) } },
      { at: 0, action: { do: 'join', who: SAM, ...besideLobby(facts, 1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    const kits = kitChoicesOf(facts);
    const pick = kits[1] ?? kits[0];
    if (pick !== undefined) {
      steps.push({ at: 20, action: { do: 'choose_kit', who: ANN, kit: pick.kit } });
    }
    const playing = countdownSeconds(facts) * 20 + 20;
    steps.push({
      at: playing + 10,
      action: { do: 'join', who: CID, ...besideLobby(facts, -1) },
      caption: 'Cid comes to watch',
    });
    steps.push({
      at: playing + FIGHT,
      action: { do: 'knock_out', who: SAM, by: ANN },
      caption: 'Ann knocks Sam out',
    });
    return steps;
  },
  laterRound: (_facts, round) => laterSteps(round),
};

/** The rounds after the first: who knocks whom out, a script each, begun once the round plays. */
const LATER_ROUNDS: readonly { readonly winner: string; readonly loser: string }[] = [
  { winner: SAM, loser: ANN },
  { winner: ANN, loser: SAM },
];

/** The steps of the match's round `round` (2 on), from the moment it plays. */
function laterSteps(round: number): readonly RoundScriptStep[] | undefined {
  const later = LATER_ROUNDS[round - 2];
  return later === undefined
    ? undefined
    : [
        {
          at: FIGHT,
          action: { do: 'knock_out', who: later.loser, by: later.winner },
          caption: `${later.winner} knocks ${later.loser} out`,
        },
      ];
}

function laterRound(round: number): RoundScript {
  const { laterRound: _later, ...rest } = DUELS_ROUND;
  return { ...rest, steps: () => laterSteps(round) ?? [] };
}

/** A match played: its rounds, every line said, and what {@link matchOf} reads from them. */
export interface DuelMatch extends MatchWords {
  readonly rounds: readonly RoundRun[];
  readonly lines: readonly string[];
  readonly ticks: number;
}

/** How long a match may take before the player gives up (ticks): five minutes. */
export const MATCH_MAX_TICKS = 20 * 60 * 5;

/**
 * Plays a whole match on `source` (the corner set, the world loaded): the first round by
 * {@link DUELS_ROUND}, then each later round from the moment the game plays it, until the match
 * is over (the game says its winner, or a draw) or {@link MATCH_MAX_TICKS} pass.
 */
export function playDuelMatch(
  source: LocalWorldSource,
  facts: RoundFacts,
  options: { readonly maxTicks?: number } = {},
): DuelMatch {
  const heard: string[] = [];
  const unsubscribe = source.subscribe((event: WorldEvent) => {
    if (event.type !== 'log' || event.line.onlyInMinecraft) return;
    if (/^Ran \d+ commands? from function /.test(event.line.text)) return;
    heard.push(event.line.text);
  });
  const most = options.maxTicks ?? MATCH_MAX_TICKS;
  const began = source.ticksRun;
  const left = () => most - (source.ticksRun - began);
  const over = () => matchOf(heard).over;
  const state = () =>
    source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts));
  const rounds: RoundRun[] = [];
  const playOne = (script: RoundScript): void => {
    const player = new RoundPlayer(source, script, facts);
    player.begin();
    while (left() > 0 && !player.done) {
      source.tick();
      player.afterTick();
    }
    rounds.push(player.result());
  };
  try {
    playOne(DUELS_ROUND);
    for (let round = 2; round < LATER_ROUNDS.length + 2; round += 1) {
      // Through the ending and the pause, to the moment the next round plays.
      while (left() > 0 && !over() && state() !== ROUND_STATES.playing) source.tick();
      if (over() || left() <= 0) break;
      playOne(laterRound(round));
    }
    // The match's last words (its winner) come as the last round ends.
    for (let i = 0; i < 40 && left() > 0 && !over(); i += 1) source.tick();
  } finally {
    unsubscribe();
  }
  return { ...matchOf(heard), rounds, lines: heard, ticks: source.ticksRun - began };
}

// ---- The match in words ------------------------------------------------------------------------

/** One round of a match as the game said it: its number, of how many, and the wins round it. */
export interface MatchRound {
  readonly round: number;
  readonly of: number;
  /** The wins of each player going into the round (after the rounds before it). */
  readonly before: readonly (readonly [string, number])[];
  /** The wins of each player after the round, in the order they were said. */
  readonly after: readonly (readonly [string, number])[];
}

/** What a match's lines say. */
export interface MatchWords {
  readonly matchRounds: readonly MatchRound[];
  /** Each player's kit by name, as the game told them. */
  readonly kits: ReadonlyMap<string, string>;
  /** The players given the default kit because they chose none. */
  readonly defaulted: readonly string[];
  /** The match's winner, when one won it. */
  readonly winner: string | undefined;
  /** Whether the match is over (won, or a draw). */
  readonly over: boolean;
}

const ROUND_LINE = /^Round (\d+) of (\d+) of the match/;
const STANDING_LINE = /^(.+) has won (\d+) of the \d+ rounds needed\.$/;
const CHOSE_LINE = /^To (.+): You will play with the (.+) kit\.$/;
const DEFAULT_LINE = /^To (.+): You chose no kit: you play with the (.+) kit\.$/;
const WON_LINE = /^(.+) won the match of .+!$/;
const DRAW_LINE = /^Nobody won \d+ rounds in \d+: the match of .+ is a draw\.$/;

/** Reads a match from the lines the game said; see {@link MatchWords}. */
export function matchOf(lines: readonly string[]): MatchWords {
  const rounds: {
    round: number;
    of: number;
    before: Map<string, number>;
    after: Map<string, number>;
  }[] = [];
  const kits = new Map<string, string>();
  const defaulted: string[] = [];
  let winner: string | undefined;
  let over = false;
  for (const line of lines) {
    const round = ROUND_LINE.exec(line);
    if (round !== null) {
      const before = new Map(rounds.at(-1)?.after);
      rounds.push({
        round: Number(round[1]),
        of: Number(round[2]),
        before,
        after: new Map(before),
      });
      continue;
    }
    const standing = STANDING_LINE.exec(line);
    if (standing !== null) {
      rounds.at(-1)?.after.set(standing[1] as string, Number(standing[2]));
      continue;
    }
    const chose = CHOSE_LINE.exec(line);
    if (chose !== null) {
      kits.set(chose[1] as string, chose[2] as string);
      continue;
    }
    const given = DEFAULT_LINE.exec(line);
    if (given !== null) {
      kits.set(given[1] as string, given[2] as string);
      if (!defaulted.includes(given[1] as string)) defaulted.push(given[1] as string);
      continue;
    }
    const won = WON_LINE.exec(line);
    if (won !== null) {
      winner = won[1];
      over = true;
      continue;
    }
    if (DRAW_LINE.test(line)) over = true;
  }
  return {
    matchRounds: rounds.map((one) => ({
      round: one.round,
      of: one.of,
      before: [...one.before],
      after: [...one.after],
    })),
    kits,
    defaulted,
    winner,
    over,
  };
}

/** A round of a match in words, with the wins going into it: "Round 2 of 3, Ann 1, Sam 0". */
export function matchRoundWords(round: MatchRound, players: readonly string[] = []): string {
  const wins = new Map(round.before);
  const names = [...new Set([...players, ...wins.keys()])];
  return [
    `Round ${round.round} of ${round.of}`,
    ...names.map((one) => `${one} ${wins.get(one) ?? 0}`),
  ].join(', ');
}
