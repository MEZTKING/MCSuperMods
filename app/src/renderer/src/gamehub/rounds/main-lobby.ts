/**
 * The main lobby's practice visit (ADR 0132 D10; B886's lowering, B889's live view and **Watch a
 * round**). Its `type` is not a game type: it plays the lobby that holds several games, so
 * `roundScriptFor` never returns it for a game. {@link MAIN_LOBBY_ROUND} names the four practice
 * players and their first steps (they arrive at the main lobby); {@link MainLobbyRun} plays the
 * whole visit on the real lowered files, one tick at a time, headless for the Main lobby Studio's
 * view or in Try it:
 *
 * 1. Ann, Sam, Kim and Lee arrive at the main lobby's spawn.
 * 2. They choose a game the main lobby's way: all four walk onto its pad; Ann opens the menu with
 *    the menu item and picks it (the menu's button runs `/trigger <ns>.msm_pick`); everyone votes
 *    for it (`/trigger <ns>.msm_game_vote`); or, in order, they wait for its turn.
 * 3. The chosen game's round starts (its own lobby's rules decide when), plays a little and is
 *    ended by its `end` function, the way a win ends it.
 * 4. Everyone is back in the main lobby.
 *
 * A picture is kept at each step and every half second: where everyone stands, the chosen game,
 * its round's state and what was said.
 */

import type { LocalWorldSource, WorldEvent } from '@msm/sim';
import { dotted, type MainLobbyFacts, ROUND_STATES, splitId, type WorldPos } from './facts';
import { cornerFor } from './run';
import type { RoundScript } from './script';

/** Whether the round is registered: `true` since B889 builds the main lobby's visit. */
export const MAIN_LOBBY_ROUND_LISTED = true;

/** The practice players of a visit. */
export const MAIN_LOBBY_PLAYERS: readonly string[] = Object.freeze(['Ann', 'Sam', 'Kim', 'Lee']);

/**
 * The main lobby's script: the four practice players arrive (their choosing and the round are
 * played by {@link MainLobbyRun}, which knows the main lobby).
 */
export const MAIN_LOBBY_ROUND: RoundScript = {
  type: 'main_lobby',
  starter: 'main-lobby',
  players: MAIN_LOBBY_PLAYERS,
  steps: () => MAIN_LOBBY_PLAYERS.map((who) => ({ at: 0, action: { do: 'join', who } })),
};

/** A step of a visit. */
export type LobbyPhase = 'arrived' | 'choosing' | 'chosen' | 'playing' | 'played' | 'back';

/** The steps' words, as the live view says them. */
export const LOBBY_PHASE_WORDS: Readonly<Record<LobbyPhase, string>> = Object.freeze({
  arrived: 'Everyone arrives',
  choosing: 'Choosing a game',
  chosen: 'A game is chosen',
  playing: 'Its round plays',
  played: 'The round ends',
  back: 'Everyone is back',
});

/** One practice player in a picture of a visit. */
export interface LobbyPlayer {
  readonly name: string;
  /** World x, y and z. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** One picture of a visit. */
export interface LobbyFrame {
  /** Ticks since the players arrived. */
  readonly tick: number;
  readonly phase: LobbyPhase;
  /** The chosen game's number (from 1), 0 while none is. */
  readonly chosen: number;
  /** The chosen game's round state (`ROUND_STATES`), 0 while none is chosen. */
  readonly state: number;
  readonly players: readonly LobbyPlayer[];
  /** The last line said so far, if any. */
  readonly line: string | undefined;
}

/** How a visit chooses: the main lobby's own way, or one asked for. */
export type ChooseWay = MainLobbyFacts['choose'];

/** The longest each wait of a visit lasts (ticks). */
export const VISIT_WAITS = Object.freeze({
  arrive: 30,
  /** A pad needs its seconds, a vote its own (30 by default, 300 at most). */
  choose: 20 * 320,
  start: 20 * 40,
  play: 40,
  /** The ending's seconds and one more. */
  back: 20 * 6,
});

/** The most ticks a whole visit takes. */
export const VISIT_MAX_TICKS =
  VISIT_WAITS.arrive + VISIT_WAITS.choose + VISIT_WAITS.start + VISIT_WAITS.play + VISIT_WAITS.back;

/** How near the spawn (blocks along x and z) a player counts as back in the main lobby. */
const BACK_REACH = 4;

/** Ticks a trigger is tried again for while the game has not enabled it yet. */
const TRIGGER_TRIES = 100;

/** Lines of the function engine's own book-keeping, left out of a visit's lines. */
const QUIET = [/^Ran \d+ commands? from function /];

/** The places a visit needs inside the test area: the spawn and every pad. */
export function lobbyFocus(lobby: MainLobbyFacts, spawn: WorldPos): WorldPos[] {
  return [
    spawn,
    ...lobby.games.flatMap((one) => (one.pad === undefined ? [] : [one.pad.from, one.pad.to])),
  ];
}

/** The test area's corner for a visit: the spawn and the pads inside it. */
export const lobbyCorner = (lobby: MainLobbyFacts, spawn: WorldPos) =>
  cornerFor(lobbyFocus(lobby, spawn));

/** One visit played on a source; see the module comment. */
export class MainLobbyRun {
  private readonly source: LocalWorldSource;
  private readonly lobby: MainLobbyFacts;
  private readonly spawn: WorldPos;
  private readonly way: ChooseWay;
  private readonly pick: number;
  private readonly players: readonly string[];
  private readonly heard: string[] = [];
  private readonly frameList: LobbyFrame[] = [];
  private unsubscribe: (() => void) | null = null;
  private phase: LobbyPhase = 'arrived';
  private began = 0;
  private phaseTick = 0;
  private pending: { who: string; objective: string; value: number; until: number }[] = [];
  private finished = false;

  /**
   * `pick` is the game's number (from 1) the players choose; `way` the way they choose it (the
   * main lobby's own by default).
   */
  constructor(
    source: LocalWorldSource,
    lobby: MainLobbyFacts,
    spawn: WorldPos,
    options: { readonly pick?: number; readonly way?: ChooseWay; players?: readonly string[] } = {},
  ) {
    this.source = source;
    this.lobby = lobby;
    this.spawn = spawn;
    this.way = options.way ?? lobby.choose;
    this.pick = Math.max(1, Math.min(lobby.games.length, options.pick ?? 1));
    this.players = options.players ?? MAIN_LOBBY_PLAYERS;
  }

  /** Whether the visit is over. */
  get done(): boolean {
    return this.finished;
  }

  /** The pictures so far. */
  get frames(): readonly LobbyFrame[] {
    return this.frameList;
  }

  /** The lines heard so far. */
  get lines(): readonly string[] {
    return this.heard;
  }

  /** The step the visit is at. */
  get step(): LobbyPhase {
    return this.phase;
  }

  /** The main lobby's holder `name` on its objective. */
  private lobbyScore(name: string): number {
    const path = splitId(this.lobby.id).path;
    return (
      this.source.functions.state.score(
        `#${dotted(path)}.${name}`,
        `${this.lobby.namespace}.msm_game`,
      ) ?? 0
    );
  }

  /** The chosen game's number (from 1), 0 while none is. */
  get chosen(): number {
    return this.lobbyScore('chosen');
  }

  /** The chosen game's round state, 0 while none is chosen. */
  private gameState(): number {
    const game = this.lobby.games[this.chosen - 1];
    if (game === undefined) return 0;
    const { namespace, path } = splitId(game.game);
    return (
      this.source.functions.state.score(`#${dotted(path)}.state`, `${namespace}.msm_game`) ?? 0
    );
  }

  /** Arrives: a floor under the spawn and the pads when there is none, and the four join. */
  begin(): void {
    const { source } = this;
    this.unsubscribe = source.subscribe((event: WorldEvent) => {
      if (event.type !== 'log' || event.line.onlyInMinecraft) return;
      if (QUIET.some((pattern) => pattern.test(event.line.text))) return;
      this.heard.push(event.line.text);
    });
    source.practice.setUserAway(true);
    this.began = source.ticksRun;
    this.placeFloor();
    this.players.forEach((who, n) => {
      source.practice.act({
        do: 'join',
        who,
        at: { pos: [this.spawn[0] + n - 1, this.spawn[1], this.spawn[2]] },
      });
    });
    this.keep();
  }

  /** Puts a floor under the spawn and the pads when the main lobby's building is not there. */
  private placeFloor(): void {
    const { source } = this;
    const { corner } = source.functions.state;
    const under = {
      x: Math.floor(this.spawn[0] - corner.x),
      y: Math.floor(this.spawn[1] - 1 - corner.y),
      z: Math.floor(this.spawn[2] - corner.z),
    };
    if (!source.world.inBounds(under) || source.world.get(under) !== null) return;
    const places = lobbyFocus(this.lobby, this.spawn);
    const xs = places.map((one) => one[0]);
    const zs = places.map((one) => one[2]);
    const y = this.spawn[1] - 1;
    source.functions.runLine(
      `fill ${Math.min(...xs) - 2} ${y} ${Math.min(...zs) - 2} ${Math.max(...xs) + 2} ${y} ${Math.max(...zs) + 2} minecraft:smooth_stone`,
      { quiet: true },
    );
  }

  /** Call after each tick of the source. */
  afterTick(): void {
    if (this.finished) return;
    const { source } = this;
    this.retryTriggers();
    const elapsed = source.ticksRun - this.phaseTick;
    const total = source.ticksRun - this.began;
    if ((total - VISIT_WAITS.arrive) % 10 === 0) this.keep();
    switch (this.phase) {
      case 'arrived':
        if (elapsed >= VISIT_WAITS.arrive) {
          this.choose();
          this.next('choosing');
        }
        return;
      case 'choosing':
        if (this.chosen > 0) this.next('chosen');
        else if (elapsed > VISIT_WAITS.choose) this.finish();
        return;
      case 'chosen':
        if (this.gameState() === ROUND_STATES.playing) this.next('playing');
        else if (elapsed > VISIT_WAITS.start) this.finish();
        return;
      case 'playing':
        if (elapsed >= VISIT_WAITS.play) {
          const game = this.lobby.games[this.chosen - 1];
          if (game !== undefined) {
            const { namespace, path } = splitId(game.game);
            source.functions.runLine(`function ${namespace}:msm_games/game/${path}/end`, {
              quiet: true,
            });
          }
          this.next('played');
        }
        return;
      case 'played':
        // Back once everyone stands by the main lobby's spawn again with the game stopped; a game
        // that starts its next round instead keeps them, and the visit ends at **The round ends**.
        if (this.everyoneBack() && this.gameState() === ROUND_STATES.waiting) {
          this.next('back');
          this.finish();
        } else if (elapsed >= VISIT_WAITS.back) this.finish();
        return;
      case 'back':
        this.finish();
        return;
    }
  }

  /** Plays until the visit is over, `maxTicks` at most. */
  playToEnd(maxTicks: number = VISIT_MAX_TICKS): void {
    if (this.unsubscribe === null && !this.finished) this.begin();
    for (let t = 0; t < maxTicks && !this.finished; t += 1) {
      this.source.tick();
      this.afterTick();
    }
    this.finish();
  }

  /** Stops listening; the practice players go. */
  stop(): void {
    this.finish();
    this.source.practice.removeAll();
  }

  private next(phase: LobbyPhase): void {
    this.phase = phase;
    this.phaseTick = this.source.ticksRun;
    this.keep();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /** The choosing, the main lobby's way. */
  private choose(): void {
    const { source, lobby } = this;
    const game = lobby.games[this.pick - 1];
    if (game === undefined) return;
    switch (this.way) {
      case 'walk': {
        const pad = game.pad;
        if (pad === undefined) return;
        const middle: WorldPos = [
          Math.floor((pad.from[0] + pad.to[0]) / 2),
          Math.min(pad.from[1], pad.to[1]),
          Math.floor((pad.from[2] + pad.to[2]) / 2),
        ];
        for (const who of this.players)
          source.practice.act({ do: 'walk', who, to: { pos: middle } });
        return;
      }
      case 'menu': {
        const [first] = this.players;
        if (first === undefined) return;
        source.practice.act({ do: 'use', who: first, item: 'minecraft:carrot_on_a_stick' });
        this.trigger(first, `${lobby.namespace}.msm_pick`, this.pick);
        return;
      }
      case 'vote':
        for (const who of this.players) {
          this.trigger(who, `${lobby.namespace}.msm_game_vote`, this.pick);
        }
        return;
      case 'in_order':
        return;
    }
  }

  /** `/trigger <objective> set <value>`, tried again each tick until the game enables it. */
  private trigger(who: string, objective: string, value: number): void {
    const outcome = this.source.practice.act({ do: 'trigger', who, objective, value, how: 'set' });
    if (!outcome.ok) {
      this.pending.push({ who, objective, value, until: this.source.ticksRun + TRIGGER_TRIES });
    }
  }

  private retryTriggers(): void {
    if (this.pending.length === 0) return;
    const now = this.source.ticksRun;
    this.pending = this.pending.filter((one) => {
      if (now > one.until) return false;
      const outcome = this.source.practice.act({
        do: 'trigger',
        who: one.who,
        objective: one.objective,
        value: one.value,
        how: 'set',
      });
      return !outcome.ok;
    });
  }

  /** Whether every practice player stands within a few blocks of the main lobby's spawn. */
  private everyoneBack(): boolean {
    const views = this.source.practice.views();
    return this.players.every((name) => {
      const view = views.find((one) => one.name === name);
      return (
        view?.online === true &&
        Math.abs(view.pos[0] - (this.spawn[0] + 0.5)) <= BACK_REACH &&
        Math.abs(view.pos[2] - (this.spawn[2] + 0.5)) <= BACK_REACH
      );
    });
  }

  /** Keeps a picture of now. */
  private keep(): void {
    const views = this.source.practice.views();
    this.frameList.push({
      tick: this.source.ticksRun - this.began,
      phase: this.phase,
      chosen: this.chosen,
      state: this.gameState(),
      players: this.players.flatMap((name) => {
        const view = views.find((one) => one.name === name);
        return view === undefined || !view.online
          ? []
          : [{ name, x: view.pos[0], y: view.pos[1], z: view.pos[2] }];
      }),
      line: this.heard.at(-1),
    });
  }
}
