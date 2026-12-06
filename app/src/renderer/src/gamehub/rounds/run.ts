/**
 * Plays a round script (B728, ADR 0132 D10) on a `LocalWorldSource` running the game's real
 * lowered files: you watch from outside the game, the script's practice players join, the round
 * starts, and each step is done at its tick until the round is won (the game's state reaches
 * "ending") or the script runs out. Try it's **Watch a round** drives a {@link RoundPlayer} from
 * its own clock; the Game tab's live view (B732) calls {@link playRoundHeadless}, which ticks a
 * source of its own as fast as it can.
 *
 * What the runner adds to the game is said: a missing bed at a team's bed place is put there
 * (the arena's own beds come with its building), and in a headless run the test area's corner is
 * set so the game's places land in it, as a games ground sets it.
 *
 * B745: a game whose lobby has team areas or a ready rule starts from its lobby. The script's
 * players join (its first joins), walk into their teams' areas (the team they are on, else in
 * turn), stop, and say ready one after another with the lobby's `/trigger`; the script's clock
 * starts once the countdown runs (or, with team areas alone, once everyone stands in place, when
 * its own `start` step starts the round). A floor is put under the lobby when it has none
 * (said). Steps with no caption of their own show their words (`stepWords`).
 *
 * B882 (practice players 3): batch 3's steps go through {@link GameActions}, which Try it's
 * panel uses too: a carry's second walk once the first ends, a hill held for its seconds, the
 * triggers tried again until the game enables them, and the lines of what they led to ("Sam sold
 * 64 stone for 128.", "Sam is now B.") with the round's marks' own lines (`facts.ts`
 * `marksLines`: flags taken and captured, hills held, mines emptied).
 */

import type { LocalWorldSource, PracticeAction, PracticePlace, WorldEvent } from '@msm/sim';
import {
  basesOf,
  flagsOf,
  gameFunction,
  gameHolder,
  gameObjective,
  gameTag,
  gameTrigger,
  hillsOf,
  type LobbyTeamAreaFacts,
  type MainLobbyFacts,
  marksLines,
  minesOf,
  placesOf,
  ROUND_STATES,
  type RoundFacts,
  type RoundMarks,
  ranksOf,
  readyObjective,
  roundMarks,
  sellingOf,
  startsFromLobby,
  teamAreaOf,
  type WorldBox,
  type WorldPos,
} from './facts';
import {
  idWords,
  kitIndex,
  lobbyGameIndex,
  type PlayerRef,
  type RoundScript,
  type RoundScriptStep,
  type ScriptAction,
  type ScriptPlace,
  stepWords,
} from './script';

/** How long a round may run after its last step before the runner gives up (ticks). */
export const ROUND_GRACE_TICKS = 5 * 20;

/** How long the players may take in the lobby before the script goes on anyway (ticks). */
export const LOBBY_MOST_TICKS = 60 * 20;

/** Ticks between two players saying ready, so What happened reads one at a time. */
const READY_GAP_TICKS = 5;

/** The test area's size across and up (`@msm/sim`'s `AREA_SIZE_X`, `AREA_SIZE_Y`). */
const AREA_ACROSS = 48;
/** How far below the game's lowest place the area's floor lies, so falls have room. */
export const ROOM_BELOW = 12;

/** Chat colours that are also dye colours, for the beds the runner puts down. */
const BED_COLOURS = new Set(['black', 'gray', 'blue', 'green', 'red', 'yellow', 'white']);

/** How a round went. */
export interface RoundRun {
  /** Whether the round was won (or ended) before the script ran out. */
  readonly won: boolean;
  /** The practice players the game tagged as winners. */
  readonly winners: readonly string[];
  /** What What happened said while it played, without the "only in Minecraft" lines. */
  readonly lines: readonly string[];
  /** The ticks it took. */
  readonly ticks: number;
  /** B882: batch 3's marks at the end (flags, hills, mines), for the hub's round view. */
  readonly marks?: RoundMarks;
}

/** Lines of the function engine's own book-keeping, left out of a round's lines. */
const QUIET = [/^Ran \d+ commands? from function /];

/** One round played on a source; see the module comment. */
export class RoundPlayer {
  private readonly source: LocalWorldSource;
  private readonly facts: RoundFacts;
  private readonly script: RoundScript;
  private steps: readonly RoundScriptStep[];
  private readonly heard: string[] = [];
  private next = 0;
  private beganTick = 0;
  private startTick = 0;
  /** B745: whether the round still waits for the lobby's own steps. */
  private inLobby = false;
  private lobbyTicks = 0;
  private lastReady = -READY_GAP_TICKS;
  /** The lobby tick each player was sent to their team's area at. */
  private readonly sent = new Map<string, number>();
  private readonly ready = new Set<string>();
  /** The steps done out of turn (the first joins of a round that starts from its lobby). */
  private readonly early = new Set<number>();
  private lastAt = 0;
  private finished = false;
  private ended = false;
  private unsubscribe: (() => void) | null = null;
  /** B882: batch 3's steps, their follow-ups and the marks' lines. */
  private readonly actions: GameActions;
  /** The caption of the step done last, for the panel. */
  caption: string | undefined;
  /** B889: whether a match of several rounds is played to its end (the `series` mechanic). */
  private readonly match: boolean;
  /** B889: the match's round being played (from 1). */
  private round = 1;
  /** B889: the tick a match's round ended at, while the next one has not begun. */
  private betweenSince: number | null = null;

  /**
   * With `options.match`, a game that plays a match of several rounds (the `series` mechanic)
   * whose script has later rounds is played to the match's end: after each round the runner
   * waits for the next one and plays its steps (B889; Duels's best of three).
   */
  constructor(
    source: LocalWorldSource,
    script: RoundScript,
    facts: RoundFacts,
    lobby?: MainLobbyFacts,
    options: { readonly match?: boolean } = {},
  ) {
    this.source = source;
    this.script = script;
    this.facts = facts;
    this.match =
      options.match === true &&
      script.laterRound !== undefined &&
      facts.mechanics.some((one) => one.type === 'series');
    this.actions = new GameActions(source, facts, lobby, (ref) => this.resolve(ref));
    this.steps = [...script.steps(facts)].sort((a, b) => a.at - b.at);
    this.lastAt = this.steps.at(-1)?.at ?? 0;
  }

  /** Whether the round is over (won, ended or out of steps). */
  get done(): boolean {
    return this.finished;
  }

  /** The lines heard so far. */
  get lines(): readonly string[] {
    return this.heard;
  }

  /** Starts: you watch from outside, the players join, the steps at tick 0 are done. */
  begin(): void {
    const { source } = this;
    this.unsubscribe = source.subscribe((event: WorldEvent) => {
      if (event.type !== 'log' || event.line.onlyInMinecraft) return;
      if (QUIET.some((pattern) => pattern.test(event.line.text))) return;
      this.heard.push(event.line.text);
    });
    source.practice.setUserAway(true);
    this.beganTick = source.ticksRun;
    this.startTick = source.ticksRun;
    this.actions.watchMarks();
    this.placeBeds();
    if (startsFromLobby(this.facts)) {
      this.inLobby = true;
      this.placeLobbyFloor();
      this.steps.forEach((step, at) => {
        if (step.at !== 0 || step.action.do !== 'join') return;
        this.early.add(at);
        this.run(step.action);
      });
    } else this.due(0);
  }

  /** Whether the round still waits in its lobby (B745). */
  get lobby(): boolean {
    return this.inLobby;
  }

  /** Call after each tick of the source: the steps that are due, and whether the round ended. */
  afterTick(): void {
    if (this.finished) return;
    this.actions.afterTick();
    if (this.inLobby) {
      this.stepLobby();
      return;
    }
    if (this.betweenSince !== null) {
      this.stepBetween();
      return;
    }
    const elapsed = this.source.ticksRun - this.startTick;
    this.due(elapsed);
    const state = this.source.functions.state.score(
      gameHolder(this.facts, 'state'),
      gameObjective(this.facts),
    );
    if (state === ROUND_STATES.ending && this.next > 0) {
      this.ended = true;
      if (this.match && !this.matchOver()) this.betweenSince = this.source.ticksRun;
      else this.finish();
    } else if (this.next >= this.steps.length && elapsed > this.lastAt + ROUND_GRACE_TICKS) {
      this.finish();
    }
  }

  /** The match's round being played (from 1; 1 for a game of single rounds). */
  get matchRound(): number {
    return this.round;
  }

  /** Whether the game said the match is over (its winner, or a draw; `series`'s last lines). */
  private matchOver(): boolean {
    return this.heard.some(
      (line) => / won the match of .+!$/.test(line) || /^Nobody won \d+ rounds in \d+:/.test(line),
    );
  }

  /**
   * B889: between two rounds of a match: the match ends when the game says so (or the players
   * are back in its lobby); the next round's steps start when it plays.
   */
  private stepBetween(): void {
    const since = this.betweenSince ?? this.source.ticksRun;
    const state = this.source.functions.state.score(
      gameHolder(this.facts, 'state'),
      gameObjective(this.facts),
    );
    if (this.matchOver() || this.source.ticksRun - since > LOBBY_MOST_TICKS) {
      this.finish();
      return;
    }
    if (state !== ROUND_STATES.playing) return;
    const steps = this.script.laterRound?.(this.facts, this.round + 1) ?? [];
    if (steps.length === 0) {
      this.finish();
      return;
    }
    this.round += 1;
    this.betweenSince = null;
    this.steps = [...steps].sort((a, b) => a.at - b.at);
    this.next = 0;
    this.early.clear();
    this.lastAt = this.steps.at(-1)?.at ?? 0;
    this.startTick = this.source.ticksRun;
  }

  /** How the round went so far. */
  result(): RoundRun {
    const winner = gameTag(this.facts, 'winner');
    const tags = this.source.functions.state.tags;
    return {
      won: this.ended,
      winners: this.script.players.filter((name) => tags.get(name)?.has(winner) === true),
      lines: [...this.heard],
      ticks: this.source.ticksRun - this.beganTick,
      ...(this.actions.hasMarks ? { marks: this.actions.currentMarks() } : {}),
    };
  }

  /** Stops listening; the practice players go and you are back in the game. */
  stop(): void {
    this.finish();
    this.source.practice.removeAll();
  }

  private finish(): void {
    this.finished = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private due(elapsed: number): void {
    while (this.next < this.steps.length) {
      const step = this.steps[this.next] as RoundScriptStep;
      if (step.at > elapsed) break;
      this.next += 1;
      if (this.early.has(this.next - 1)) continue;
      // The lobby's ready players start the round; the script's own start would start it again.
      if (step.action.do === 'start' && this.facts.lobby?.ready !== undefined) continue;
      const words =
        step.caption ??
        stepWords(step.action, (ref) => this.resolve(ref), this.facts, this.actions.lobby);
      if (words !== undefined) this.caption = words;
      this.run(step.action);
    }
  }

  /** The round's state now. */
  private stateNow(): number | undefined {
    return this.source.functions.state.score(
      gameHolder(this.facts, 'state'),
      gameObjective(this.facts),
    );
  }

  /** The team area a player walks into: their own team's, else the next in turn. */
  private teamAreaFor(name: string, index: number): LobbyTeamAreaFacts | undefined {
    const areas = this.facts.lobby?.teamAreas.filter((one) => one.box !== undefined) ?? [];
    const team = this.source.functions.state.teamOf.get(name);
    const own = team === undefined ? undefined : teamAreaOf(this.facts, team);
    if (own?.box !== undefined) return own;
    return areas.length === 0 ? undefined : areas[index % areas.length];
  }

  /**
   * One tick in the lobby (B745): each player is sent to their team's area, says ready once
   * they stand still, and the script's clock starts when the countdown runs (or everyone is in
   * place, with no ready rule).
   */
  private stepLobby(): void {
    const { source, facts } = this;
    const lobby = facts.lobby;
    this.lobbyTicks += 1;
    const views = source.practice.views();
    const viewOf = (name: string) => views.find((one) => one.name === name);
    this.script.players.forEach((name, index) => {
      const view = viewOf(name);
      if (view === undefined || !view.online || this.sent.has(name) || this.lobbyTicks < 5) return;
      const area = this.teamAreaFor(name, index);
      if (area?.box !== undefined) {
        source.practice.act({ do: 'walk', who: name, to: { box: boxOf(area.box) } });
        this.caption = 'The players walk into their teams’ areas';
      }
      this.sent.set(name, this.lobbyTicks);
    });
    if (lobby?.ready !== undefined && this.lobbyTicks >= this.lastReady + READY_GAP_TICKS) {
      for (const name of this.script.players) {
        const sentAt = this.sent.get(name);
        if (sentAt === undefined || this.ready.has(name)) continue;
        if (viewOf(name)?.walking === true || this.lobbyTicks < sentAt + 10) continue;
        const outcome = source.practice.act({
          do: 'trigger',
          who: name,
          objective: readyObjective(facts),
        });
        // The game enables the trigger once a second; until then the player tries again.
        if (outcome.ok) {
          this.ready.add(name);
          this.lastReady = this.lobbyTicks;
          this.caption = `${name} is ready.`;
        }
        break;
      }
    }
    const state = this.stateNow();
    const placed = this.script.players.every(
      (name) => this.sent.has(name) && viewOf(name)?.walking !== true,
    );
    const going =
      lobby?.ready !== undefined
        ? state !== undefined && state >= ROUND_STATES.countdown
        : placed && this.lobbyTicks > 5;
    if (going || this.lobbyTicks > LOBBY_MOST_TICKS) {
      this.inLobby = false;
      this.startTick = source.ticksRun;
      this.due(0);
    }
  }

  /** Puts a floor under the lobby when there is none under its spawn (said). */
  private placeLobbyFloor(): void {
    const { source } = this;
    const lobby = this.facts.lobby;
    const spawn = lobby?.spawn;
    if (lobby === undefined || spawn === undefined) return;
    const { corner } = source.functions.state;
    const under = {
      x: Math.floor(spawn[0] - corner.x),
      y: Math.floor(spawn[1] - 1 - corner.y),
      z: Math.floor(spawn[2] - corner.z),
    };
    if (!source.world.inBounds(under) || source.world.get(under) !== null) return;
    const xs = [spawn[0]];
    const zs = [spawn[2]];
    for (const one of lobby.teamAreas) {
      if (one.box === undefined) continue;
      xs.push(one.box.from[0], one.box.to[0]);
      zs.push(one.box.from[2], one.box.to[2]);
    }
    const clip = (value: number, low: number, size: number): number =>
      Math.min(low + size - 1, Math.max(low, Math.floor(value)));
    const x0 = clip(Math.min(...xs) - 2, corner.x, source.world.sizeX);
    const x1 = clip(Math.max(...xs) + 2, corner.x, source.world.sizeX);
    const z0 = clip(Math.min(...zs) - 2, corner.z, source.world.sizeZ);
    const z1 = clip(Math.max(...zs) + 2, corner.z, source.world.sizeZ);
    const y = Math.floor(spawn[1]) - 1;
    source.functions.runLine(`fill ${x0} ${y} ${z0} ${x1} ${y} ${z1} minecraft:smooth_stone keep`, {
      as: null,
      quiet: true,
    });
    source.log.info(
      'Try it put a floor under the lobby (your lobby’s own floor comes with its building).',
    );
  }

  private run(action: ScriptAction): void {
    const { source, facts } = this;
    if (action.do === 'start') {
      if (source.functions.exists(gameFunction(facts, 'start'))) {
        source.functions.runFunction(gameFunction(facts, 'start'), { as: null, quiet: true });
      }
      return;
    }
    if (this.actions.act(action)) return;
    const practice = this.practiceAction(action);
    if (practice !== undefined) source.practice.act(practice);
  }

  /** The marks of batch 3's mechanics as the round last read them (B882). */
  marks(): RoundMarks {
    return this.actions.currentMarks();
  }

  private practiceAction(action: ScriptAction): PracticeAction | undefined {
    const name = (ref: PlayerRef): string | undefined => this.resolve(ref);
    switch (action.do) {
      case 'join': {
        const at = action.at === undefined ? undefined : this.place(action.at);
        const team =
          action.team === undefined
            ? undefined
            : typeof action.team === 'string'
              ? action.team
              : basesOf(this.facts)[action.team.base]?.team;
        return {
          do: 'join',
          who: action.who,
          ...(at === undefined ? {} : { at }),
          ...(team === undefined ? {} : { team }),
        };
      }
      case 'leave': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'leave', who };
      }
      case 'walk': {
        const who = name(action.who);
        const to = this.place(action.to);
        return who === undefined || to === undefined ? undefined : { do: 'walk', who, to };
      }
      case 'hit': {
        const who = name(action.who);
        const target = name(action.target);
        return who === undefined || target === undefined ? undefined : { do: 'hit', who, target };
      }
      case 'knock_out': {
        const who = name(action.who);
        const by = name(action.by);
        return who === undefined || by === undefined ? undefined : { do: 'knock_out', who, by };
      }
      case 'break_under': {
        const who = name(action.who);
        const target = name(action.target);
        return who === undefined || target === undefined
          ? undefined
          : { do: 'break_under', who, target };
      }
      case 'break': {
        const who = name(action.who);
        const at = this.place(action.at);
        return who === undefined || at === undefined || !('pos' in at)
          ? undefined
          : { do: 'break', who, at: at.pos };
      }
      case 'hit_thing': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'hit_thing', who, type: action.type };
      }
      case 'type': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'type', who, line: action.line };
      }
      case 'stop': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'stop', who };
      }
      case 'use_thing': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'use_thing', who, type: action.type };
      }
      case 'shoot': {
        const who = name(action.who);
        const target =
          typeof action.target === 'object' && 'thing' in action.target
            ? { thing: action.target.thing }
            : name(action.target as PlayerRef);
        return who === undefined || target === undefined
          ? undefined
          : {
              do: 'shoot',
              who,
              target,
              ...(action.damage === undefined ? {} : { damage: action.damage }),
            };
      }
      case 'trigger': {
        const who = name(action.who);
        return who === undefined
          ? undefined
          : {
              do: 'trigger',
              who,
              objective: action.objective,
              ...(action.value === undefined ? {} : { value: action.value, how: 'set' as const }),
            };
      }
      case 'ready': {
        const who = name(action.who);
        return who === undefined
          ? undefined
          : {
              do: 'trigger',
              who,
              objective: readyObjective(this.facts),
              value: action.ready === false ? 2 : 1,
              how: 'set',
            };
      }
      case 'pick': {
        const who = name(action.who);
        return who === undefined
          ? undefined
          : {
              do: 'pick',
              who,
              ...(action.choice === undefined ? {} : { choice: action.choice }),
              ...(action.button === undefined ? {} : { button: action.button }),
              ...(action.dialog === undefined
                ? {}
                : {
                    dialog: action.dialog as NonNullable<
                      Extract<PracticeAction, { do: 'pick' }>['dialog']
                    >,
                  }),
            };
      }
      case 'use': {
        const who = name(action.who);
        return who === undefined ? undefined : { do: 'use', who, item: action.item };
      }
      case 'place': {
        const who = name(action.who);
        const at = this.place(action.at);
        if (who === undefined || at === undefined) return undefined;
        const pos = 'pos' in at ? at.pos : 'box' in at ? boxFloor(at.box) : undefined;
        return pos === undefined ? undefined : { do: 'place', who, at: pos, block: action.block };
      }
      default:
        // `start` and batch 3's steps are done by `run` and `GameActions`.
        return undefined;
    }
  }

  /** A player reference's name now: by role or team as the game dealt them. */
  private resolve(ref: PlayerRef): string | undefined {
    if (typeof ref === 'string') return ref;
    const { tags, teamOf } = this.source.functions.state;
    const players = this.script.players;
    if ('role' in ref) {
      const tag = gameTag(this.facts, `role.${ref.role}`);
      return players.filter((one) => tags.get(one)?.has(tag) === true)[ref.index ?? 0];
    }
    const base = this.resolve(ref.teamOf);
    const team = base === undefined ? undefined : teamOf.get(base);
    if (team === undefined) return undefined;
    const same = players.filter((one) =>
      ref.other === true
        ? teamOf.get(one) !== undefined && teamOf.get(one) !== team
        : teamOf.get(one) === team && one !== base,
    );
    return same[ref.index ?? 0];
  }

  /** A script place as a practice place (world positions). */
  private place(place: ScriptPlace): PracticePlace | undefined {
    const own = practicePlace(
      this.facts,
      this.actions.lobby,
      place,
      (ref) => this.resolve(ref),
      (name) => this.source.functions.state.teamOf.get(name),
    );
    if (own !== null) return own;
    if ('pos' in place) return { pos: [place.pos[0], place.pos[1], place.pos[2]] };
    if ('area' in place) return { area: place.area };
    if ('box' in place) return { box: boxOf(place.box) };
    if ('teamArea' in place) {
      const team =
        typeof place.teamArea === 'string'
          ? place.teamArea
          : (() => {
              const who = this.resolve((place.teamArea as { of: PlayerRef }).of);
              return who === undefined ? undefined : this.source.functions.state.teamOf.get(who);
            })();
      const box = team === undefined ? undefined : teamAreaOf(this.facts, team)?.box;
      return box === undefined ? undefined : { box: boxOf(box) };
    }
    if ('bedOf' in place) {
      const who = this.resolve(place.bedOf);
      const team = who === undefined ? undefined : this.source.functions.state.teamOf.get(who);
      const bed = basesOf(this.facts).find((one) => one.team === team)?.bed;
      return bed === undefined ? undefined : { pos: [bed[0], bed[1], bed[2]] };
    }
    if (!('near' in place)) return undefined;
    const who = this.resolve(place.near);
    const view = this.source.practice.views().find((one) => one.name === who);
    if (view === undefined) return undefined;
    const [x, y, z] = view.pos;
    return { pos: [x + (place.dx ?? 1), y, z + (place.dz ?? 0)] };
  }

  /** Puts a bed at each team's bed place in the test area where there is none (said). */
  private placeBeds(): void {
    const { source } = this;
    const { corner } = source.functions.state;
    let placed = 0;
    for (const base of basesOf(this.facts)) {
      const at = {
        x: Math.floor(base.bed[0] - corner.x),
        y: Math.floor(base.bed[1] - corner.y),
        z: Math.floor(base.bed[2] - corner.z),
      };
      if (!source.world.inBounds(at) || source.world.get(at) !== null) continue;
      const colour = source.functions.state.teams.get(base.team)?.colour ?? 'red';
      const bed = BED_COLOURS.has(colour) ? colour : 'red';
      source.functions.runLine(
        `setblock ${base.bed[0]} ${base.bed[1]} ${base.bed[2]} minecraft:${bed}_bed[part=foot]`,
        { as: null, quiet: true },
      );
      placed += 1;
    }
    if (placed > 0) {
      source.log.info(
        `Try it put ${placed === 1 ? 'a bed' : `${placed} beds`} where the teams’ beds go (your arena’s own beds come with its building).`,
      );
    }
  }
}

/** A box as the sim's practice place takes it. */
function boxOf(box: WorldBox): {
  from: [number, number, number];
  to: [number, number, number];
} {
  return {
    from: [box.from[0], box.from[1], box.from[2]],
    to: [box.to[0], box.to[1], box.to[2]],
  };
}

/** The block in the middle of a box's lowest layer (where a block is placed in it). */
function boxFloor(box: {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}): [number, number, number] {
  const middle = (i: 0 | 2) => Math.floor((box.from[i] + box.to[i]) / 2);
  return [middle(0), Math.min(box.from[1], box.to[1]), middle(2)];
}

/**
 * The corner that puts a game's places in the test area: their middle across, their lowest
 * place {@link ROOM_BELOW} blocks up (as a games ground centres its building).
 */
export function cornerFor(places: readonly WorldPos[]): { x: number; y: number; z: number } {
  if (places.length === 0) return { x: 0, y: 0, z: 0 };
  const xs = places.map((one) => one[0]);
  const ys = places.map((one) => one[1]);
  const zs = places.map((one) => one[2]);
  const middle = (list: readonly number[]): number =>
    Math.floor((Math.min(...list) + Math.max(...list) + 1) / 2);
  return {
    x: middle(xs) - AREA_ACROSS / 2,
    y: Math.floor(Math.min(...ys)) - ROOM_BELOW,
    z: middle(zs) - AREA_ACROSS / 2,
  };
}

/**
 * Plays a round on a source of its own (the Game tab's live view, the tests): the corner set
 * from the script's places, ticked until the round ends or the script gives up, `maxTicks` at
 * most.
 */
export function playRoundHeadless(
  source: LocalWorldSource,
  script: RoundScript,
  facts: RoundFacts,
  options: { readonly maxTicks?: number; readonly focus?: readonly WorldPos[] } = {},
): RoundRun {
  source.functions.state.corner = cornerFor(options.focus ?? focusOf(script, facts));
  // The world loads (the load functions run) before anyone joins, as in the game.
  source.tick();
  const player = new RoundPlayer(source, script, facts);
  player.begin();
  const most = options.maxTicks ?? 20 * 60 * 5;
  for (let i = 0; i < most && !player.done; i += 1) {
    source.tick();
    player.afterTick();
  }
  const run = player.result();
  player.stop();
  return run;
}

/** The places a headless run fits in the test area: the script's own, else the game's. */
export function focusOf(script: RoundScript, facts: RoundFacts): readonly WorldPos[] {
  return script.focus?.(facts) ?? placesOf(facts);
}

// ---- Batch 3's steps (B882, practice players 3) ------------------------------------------------

/** How long a trigger is tried again until the game enables it (ticks). */
const TRIGGER_TRIES_TICKS = 40;
/** How long a sale or a rank-up is watched for its result (ticks). */
const WATCH_TICKS = 10 * 20;
/** Ticks a carrier waits at the flag before walking on, so the game hands it over. */
const CARRY_WAIT_TICKS = 5;

/** The batch 3 steps {@link GameActions} does. */
type GameAction = Extract<
  ScriptAction,
  {
    do: 'carry' | 'hold' | 'mine' | 'sell' | 'rank_up' | 'choose_kit' | 'go_home' | 'choose_game';
  }
>;

const GAME_ACTIONS: ReadonlySet<string> = new Set([
  'carry',
  'hold',
  'mine',
  'sell',
  'rank_up',
  'choose_kit',
  'go_home',
  'choose_game',
]);

/** Whether a script step is one of batch 3's, done by {@link GameActions}. */
export const isGameAction = (action: ScriptAction): action is GameAction =>
  GAME_ACTIONS.has(action.do);

/**
 * A batch 3 script place as a practice place (world positions): `null` when the place is not one
 * of batch 3's (the caller reads it), `undefined` when the game has no such place.
 */
export function practicePlace(
  facts: RoundFacts,
  lobby: MainLobbyFacts | undefined,
  place: ScriptPlace,
  resolve: (ref: PlayerRef) => string | undefined,
  teamOf: (name: string) => string | undefined,
): PracticePlace | undefined | null {
  const boxPlace = (box: WorldBox | undefined): PracticePlace | undefined =>
    box === undefined ? undefined : { box: boxOf(box) };
  if ('flagOf' in place) {
    const flag = flagsOf(facts).find(
      (one) => one.team === place.flagOf || one.teamId === place.flagOf,
    );
    return boxPlace(flag?.base);
  }
  if ('baseOf' in place) {
    const team =
      typeof place.baseOf === 'string'
        ? place.baseOf
        : (() => {
            const who = resolve((place.baseOf as { of: PlayerRef }).of);
            return who === undefined ? undefined : teamOf(who);
          })();
    const flag = flagsOf(facts).find((one) => one.team === team || one.teamId === team);
    return boxPlace(flag?.base);
  }
  if ('hill' in place) return boxPlace(hillsOf(facts)[place.hill]?.box);
  if ('mine' in place) {
    const mine = minesOf(facts).find((one) => one.name === place.mine || one.areaId === place.mine);
    return boxPlace(mine?.box);
  }
  if ('sellArea' in place) return boxPlace(sellingOf(facts)?.area);
  if ('pad' in place) {
    const game = lobby?.games[lobbyGameIndex(lobby, place.pad)];
    return boxPlace(game?.pad);
  }
  return null;
}

/** A follow-up {@link GameActions} keeps until it is done. */
type Pending =
  | { readonly kind: 'carry'; readonly who: string; readonly to: PracticePlace; wait: number }
  | { readonly kind: 'hold'; readonly who: string; readonly until: number; readonly from: WorldBox }
  | {
      readonly kind: 'trigger';
      readonly who: string;
      readonly objective: string;
      readonly value: number;
      until: number;
    }
  | {
      readonly kind: 'sale';
      readonly who: string;
      readonly money: number;
      readonly counts: ReadonlyMap<string, number>;
      readonly until: number;
    }
  | { readonly kind: 'rank'; readonly who: string; readonly rank: number; readonly until: number };

/**
 * Batch 3's steps on a source (B882), for a round script and for Try it's panel alike: each step
 * is a practice player's walk, mining or `/trigger`, and what follows it is kept here until done
 * (the carry's second walk, stepping off a hill, a trigger tried again, a sale's or a rank-up's
 * line). With {@link watchMarks} it also says the round's marks as they change.
 */
export class GameActions {
  private readonly source: LocalWorldSource;
  private readonly facts: RoundFacts;
  /** The main lobby choose_game uses, when the project has one. */
  readonly lobby: MainLobbyFacts | undefined;
  private readonly resolve: (ref: PlayerRef) => string | undefined;
  private pending: Pending[] = [];
  private marks: RoundMarks | undefined;
  private watching = false;

  constructor(
    source: LocalWorldSource,
    facts: RoundFacts,
    lobby: MainLobbyFacts | undefined,
    resolve: (ref: PlayerRef) => string | undefined = (ref) =>
      typeof ref === 'string' ? ref : undefined,
  ) {
    this.source = source;
    this.facts = facts;
    this.lobby = lobby;
    this.resolve = resolve;
  }

  /** Whether the game has any of batch 3's marks (flags, hills or mines). */
  get hasMarks(): boolean {
    return flagsOf(this.facts).length + hillsOf(this.facts).length + minesOf(this.facts).length > 0;
  }

  /** Starts saying the marks' changes (the first marks are read now and say nothing). */
  watchMarks(): void {
    this.watching = this.hasMarks;
    this.marks = this.watching ? roundMarks(this.source, this.facts) : undefined;
  }

  /** The marks as last read (after {@link watchMarks}), or read now. */
  currentMarks(): RoundMarks {
    return this.marks ?? roundMarks(this.source, this.facts);
  }

  /** Does a batch 3 step; `false` when the step is not one of them. */
  act(action: ScriptAction): boolean {
    if (!isGameAction(action)) return false;
    const who = this.resolve(action.who);
    if (who === undefined) return true;
    this.doAction(who, action);
    return true;
  }

  private place(place: ScriptPlace): PracticePlace | undefined {
    const own = practicePlace(this.facts, this.lobby, place, this.resolve, (name) =>
      this.source.functions.state.teamOf.get(name),
    );
    if (own !== null) return own;
    if ('pos' in place) return { pos: [place.pos[0], place.pos[1], place.pos[2]] };
    if ('area' in place) return { area: place.area };
    if ('box' in place) return { box: boxOf(place.box) };
    return undefined;
  }

  private doAction(who: string, action: GameAction): void {
    const { source, facts } = this;
    switch (action.do) {
      case 'carry': {
        const from = this.place(action.from);
        const to = this.place(action.to);
        if (from === undefined || to === undefined) return;
        source.practice.act({ do: 'walk', who, to: from });
        this.pending.push({ kind: 'carry', who, to, wait: 0 });
        return;
      }
      case 'hold': {
        const at = this.place(action.at);
        if (at === undefined) return;
        source.practice.act({ do: 'walk', who, to: at });
        if ('box' in at) {
          this.pending.push({
            kind: 'hold',
            who,
            until: source.ticksRun + Math.max(1, action.seconds) * 20,
            from: at.box,
          });
        }
        return;
      }
      case 'mine': {
        const at = this.place(action.at);
        if (at === undefined || !('box' in at)) return;
        const outcome = source.practice.act({
          do: 'mine',
          who,
          box: at.box,
          ...(action.count === undefined ? {} : { count: action.count }),
        });
        if (!outcome.ok) source.log.info(outcome.said);
        return;
      }
      case 'sell': {
        const selling = sellingOf(facts);
        if (selling === undefined) return;
        const counts = new Map<string, number>();
        const inventory = source.functions.state.games.practice.get(who)?.inventory;
        for (const one of selling.prices) counts.set(one.item, inventory?.count(one.item) ?? 0);
        this.pending.push({
          kind: 'sale',
          who,
          money: source.functions.state.score(who, selling.money) ?? 0,
          counts,
          until: source.ticksRun + WATCH_TICKS,
        });
        if (action.by === 'area') {
          const area = this.place({ sellArea: true });
          if (area !== undefined) source.practice.act({ do: 'walk', who, to: area });
        } else this.trigger(who, gameTrigger(facts, 'msm_sell'), 1);
        return;
      }
      case 'rank_up': {
        const rank = gameTrigger(facts, 'msm_rank');
        this.pending.push({
          kind: 'rank',
          who,
          rank: source.functions.state.score(who, rank) ?? 0,
          until: source.ticksRun + WATCH_TICKS,
        });
        this.trigger(who, gameTrigger(facts, 'msm_rankup'), 1);
        return;
      }
      case 'choose_kit': {
        const index = kitIndex(facts, action.kit);
        if (index >= 0) this.trigger(who, gameTrigger(facts, 'msm_kit'), index + 1);
        return;
      }
      case 'go_home':
        this.trigger(who, gameTrigger(facts, 'msm_home'), 1);
        return;
      case 'choose_game': {
        const { lobby } = this;
        if (lobby === undefined) return;
        const index = lobbyGameIndex(lobby, action.game);
        if (index < 0) return;
        const by =
          action.by ??
          (lobby.choose === 'menu' ? 'menu' : lobby.choose === 'vote' ? 'vote' : 'pad');
        if (by === 'pad') {
          const pad = this.place({ pad: action.game });
          if (pad !== undefined) source.practice.act({ do: 'walk', who, to: pad });
          return;
        }
        const name = by === 'menu' ? 'msm_pick' : 'msm_game_vote';
        this.trigger(who, `${lobby.namespace}.${name}`, index + 1);
        return;
      }
    }
  }

  /** `/trigger <objective> set <value>`, tried again each tick until the game enables it. */
  private trigger(who: string, objective: string, value: number): void {
    const outcome = this.source.practice.act({ do: 'trigger', who, objective, value, how: 'set' });
    if (!outcome.ok) {
      this.pending.push({
        kind: 'trigger',
        who,
        objective,
        value,
        until: this.source.ticksRun + TRIGGER_TRIES_TICKS,
      });
    }
  }

  /** Call after each tick: the follow-ups due and the marks' lines. */
  afterTick(): void {
    const { source } = this;
    const now = source.ticksRun;
    const views = source.practice.views();
    const viewOf = (name: string) => views.find((one) => one.name === name);
    const kept: Pending[] = [];
    for (const one of this.pending) {
      if (!this.step(one, now, viewOf(one.who))) kept.push(one);
    }
    this.pending = kept;
    if (!this.watching) return;
    const marks = roundMarks(source, this.facts);
    const { teamOf } = source.functions.state;
    for (const line of marksLines(
      this.marks,
      marks,
      this.facts,
      (name) => teamOf.get(name),
      (name) => viewOf(name)?.pos,
    )) {
      source.log.info(line);
    }
    this.marks = marks;
  }

  /** One follow-up after a tick; `true` when it is done. */
  private step(
    one: Pending,
    now: number,
    view: { readonly walking: boolean; readonly online: boolean } | undefined,
  ): boolean {
    const { source, facts } = this;
    if (view === undefined || !view.online) return true;
    switch (one.kind) {
      case 'carry':
        if (view.walking) return false;
        one.wait += 1;
        if (one.wait < CARRY_WAIT_TICKS) return false;
        source.practice.act({ do: 'walk', who: one.who, to: one.to });
        return true;
      case 'hold': {
        if (now < one.until) return false;
        // Steps off: two blocks past the box's side.
        const x = Math.max(one.from.from[0], one.from.to[0]) + 2;
        const y = Math.min(one.from.from[1], one.from.to[1]);
        const z = Math.floor((one.from.from[2] + one.from.to[2]) / 2);
        source.practice.act({ do: 'walk', who: one.who, to: { pos: [x + 0.5, y, z + 0.5] } });
        return true;
      }
      case 'trigger': {
        const outcome = source.practice.act({
          do: 'trigger',
          who: one.who,
          objective: one.objective,
          value: one.value,
          how: 'set',
        });
        if (outcome.ok) return true;
        if (now < one.until) return false;
        source.log.info(outcome.said);
        return true;
      }
      case 'sale': {
        const selling = sellingOf(facts);
        if (selling === undefined) return true;
        const money = source.functions.state.score(one.who, selling.money) ?? 0;
        if (money > one.money) {
          const inventory = source.functions.state.games.practice.get(one.who)?.inventory;
          const sold = selling.prices.flatMap((price) => {
            const gone = (one.counts.get(price.item) ?? 0) - (inventory?.count(price.item) ?? 0);
            return gone > 0 ? [`${gone} ${idWords(price.item).toLowerCase()}`] : [];
          });
          const what = sold.length === 0 ? 'what they carried' : joinWords(sold);
          source.log.info(`${one.who} sold ${what} for ${money - one.money}.`);
          return true;
        }
        if (now < one.until) return false;
        source.log.info(`${one.who} had nothing the game buys.`);
        return true;
      }
      case 'rank': {
        const rank = source.functions.state.score(one.who, gameTrigger(facts, 'msm_rank')) ?? 0;
        if (rank !== one.rank) {
          const name = ranksOf(facts)[rank]?.name ?? String(rank);
          source.log.info(`${one.who} is now ${name}.`);
          return true;
        }
        return now >= one.until;
      }
    }
  }
}

/** "a", "a and b", "a, b and c". */
function joinWords(list: readonly string[]): string {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
}
