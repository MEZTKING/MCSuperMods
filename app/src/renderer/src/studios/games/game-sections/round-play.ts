/**
 * The Game Studio's live round (B732, ADR 0132 D10): the game and the mod's games pieces lowered
 * by their own kinds (the real files, as an export writes them), then the type's round script
 * (`gamehub/rounds`, B728) played on them by `@msm/sim` headless, as fast as it goes, with a
 * picture of the round kept at each thing that happened: where the practice players stand, their
 * hearts, who is out, the round's state and the last line. The Round view plays the pictures back.
 *
 * Headless means no renderer and no clock: a round of the four batch 1 types takes 20 to 110 ms
 * (B728's measure), so it runs after a short pause in the edits and never while typing.
 *
 * What the live view adds to the files is said in its notes: vanilla's bed tag and the beds'
 * `part` states stand in for the user's jar (Try it reads them there), and the floor's and the
 * mines' corners are copied from their areas as the plugin's project expanders copy them before an
 * export (B888: with the mines' ore templates, as the lowering writes them).
 *
 * @packageDocumentation
 */

import { type Element, type Json, type Project, stableStringify } from '@msm/core';
import type { ElementKind, OutputFile, Target } from '@msm/plugin-api';
import { gamesKinds } from '@msm/plugin-games';
import { LocalWorldSource } from '@msm/sim';
import {
  cornerFor,
  focusOf,
  gameHolder,
  gameObjective,
  ROUND_STATES,
  RoundPlayer,
  type RoundScript,
  roundFactsOf,
  roundScriptFor,
} from '../../../gamehub/rounds';
import { mineTemplatesOf, withMineCorners } from '../../../gamehub/rounds/prison';
import { elementsOf, isObject, type JsonObject, objectOf } from '../games-model';
import { GAME_PIECE_KINDS } from './game-model';

/** The sixteen bed colours (the beds tag's members). */
const BED_COLOURS = [
  'white',
  'orange',
  'magenta',
  'light_blue',
  'yellow',
  'lime',
  'pink',
  'gray',
  'light_gray',
  'cyan',
  'purple',
  'blue',
  'brown',
  'green',
  'red',
  'black',
];
const BEDS = BED_COLOURS.map((colour) => `minecraft:${colour}_bed`);

/** The beds' `part` states, standing in for the jar's block states. */
const BED_STATES: ReadonlyMap<string, string> = new Map(
  BEDS.map((id) => [
    id,
    JSON.stringify({ variants: { 'part=foot': { model: 'b' }, 'part=head': { model: 'b' } } }),
  ]),
);

/** The longest a live round runs (ticks): two minutes of game time. */
export const ROUND_MAX_TICKS = 20 * 120;

/** The most pictures a round keeps. */
const MAX_FRAMES = 160;

/** A round state's words. */
export const STATE_WORDS: Readonly<Record<RoundStateName, string>> = Object.freeze({
  waiting: 'Waiting',
  countdown: 'Countdown',
  playing: 'Playing',
  ending: 'Ending',
});

/** A round state. */
export type RoundStateName = keyof typeof ROUND_STATES;

/** One practice player in a picture of the round. */
export interface FramePlayer {
  readonly name: string;
  /** Hearts: most health over two. */
  readonly hearts: number;
  /** Health in hearts. */
  readonly health: number;
  readonly out: boolean;
  readonly team: string | null;
  readonly colour: string | null;
  /** World x and z. */
  readonly x: number;
  readonly z: number;
}

/** One picture of the round. */
export interface RoundFrame {
  /** Ticks since the round's players joined. */
  readonly tick: number;
  readonly state: RoundStateName;
  readonly players: readonly FramePlayer[];
  /** The last line heard so far, if any. */
  readonly line: string | undefined;
  /** What the step played last shows ("Alex takes a heart from Sam"). */
  readonly caption: string | undefined;
}

/** One state of the round strip and how long it lasted. */
export interface StripPart {
  readonly state: RoundStateName;
  readonly ticks: number;
}

/** A round played for the live view. */
export interface RoundPlay {
  readonly frames: readonly RoundFrame[];
  readonly won: boolean;
  readonly winners: readonly string[];
  readonly lines: readonly string[];
  readonly ticks: number;
  /** The round strip: the states in order with the time in each. */
  readonly strip: readonly StripPart[];
  /** The test area's corner in world x and z (the scene's top left). */
  readonly corner: { readonly x: number; readonly z: number };
  /**
   * B883: after a round that ended, what is not as it was before the round (`'the border'`,
   * `'game rules'`): empty when the world is handed back as it was; `null` when the round did not
   * end (an endless game hands back only when stopped).
   */
  readonly leftChanged: readonly string[] | null;
}

/** Why there is no round to show. */
export type NoRound =
  | { readonly reason: 'no-script'; readonly type: string }
  | { readonly reason: 'failed'; readonly message: string };

/** The lowered files as the simulation reads them: JSON as text, bytes as bytes. */
function simFiles(files: readonly OutputFile[]): Map<string, string | Uint8Array> {
  const out = new Map<string, string | Uint8Array>();
  for (const file of files) {
    out.set(
      file.path,
      file.contents instanceof Uint8Array ? file.contents : stableStringify(file.contents),
    );
  }
  return out;
}

const KINDS: ReadonlyMap<string, ElementKind> = new Map(gamesKinds.map((kind) => [kind.id, kind]));

/**
 * The elements lowered with a game: `game` (the edited one) and the mod's games pieces it names
 * (a team, area, timer, score or kit whose id the game holds), the floor's corners copied from its
 * area when they are not set.
 */
export function roundElements(project: Project, game: Element): Element[] {
  const named = JSON.stringify(game.data);
  const pieces = GAME_PIECE_KINDS.flatMap((kind) => elementsOf(project, kind)).filter(
    (one) => one.id !== game.id && named.includes(JSON.stringify(one.id)),
  );
  const areas = new Map<string, JsonObject>(
    pieces
      .filter((one) => one.kind === 'msm:area')
      .map((one) => [one.id as string, objectOf(one.data)]),
  );
  const data = objectOf(game.data);
  const mechanics = Array.isArray(data.mechanics)
    ? data.mechanics.map((mechanic): Json => {
        if (isObject(mechanic) && mechanic.type === 'mines') {
          return withMineCorners(mechanic, (id) => areas.get(id));
        }
        if (!isObject(mechanic) || mechanic.type !== 'floor') return mechanic;
        if (Array.isArray(mechanic.from) && Array.isArray(mechanic.to)) return mechanic;
        const area = areas.get(typeof mechanic.area === 'string' ? mechanic.area : '');
        if (area === undefined || !Array.isArray(area.from) || !Array.isArray(area.to)) {
          return mechanic;
        }
        return { ...mechanic, from: area.from, to: area.to };
      })
    : undefined;
  const copied = { ...game, data: mechanics === undefined ? data : { ...data, mechanics } };
  return [...pieces, copied as Element];
}

/** The files of `elements`, merged as an export merges them (tags joined). */
export async function lowerRoundFiles(
  elements: readonly Element[],
  target: Target,
): Promise<OutputFile[]> {
  const byPath = new Map<string, OutputFile[]>();
  for (const one of elements) {
    const kind = KINDS.get(one.kind);
    if (kind === undefined) continue;
    for (const file of await kind.lower(one, target)) {
      byPath.set(file.path, [...(byPath.get(file.path) ?? []), file]);
    }
  }
  const out: OutputFile[] = [];
  for (const list of byPath.values()) {
    const [first] = list;
    if (first === undefined) continue;
    if (first.merge === 'tag' && list.length > 1) {
      const values = list.flatMap((file) => {
        const contents = file.contents as { values?: Json[] } | null;
        return Array.isArray(contents?.values) ? contents.values : [];
      });
      out.push({ ...first, contents: { values: values as Json[] } });
    } else out.push(first);
  }
  return out;
}

const stateName = (value: number | undefined): RoundStateName => {
  const found = (Object.entries(ROUND_STATES) as [RoundStateName, number][]).find(
    ([, number]) => number === value,
  );
  return found?.[0] ?? 'waiting';
};

/** The round strip of `frames`: each run of one state, with its ticks. */
export function stripOf(frames: readonly RoundFrame[], end: number): StripPart[] {
  const out: { state: RoundStateName; from: number }[] = [];
  for (const frame of frames) {
    if (out.at(-1)?.state !== frame.state) out.push({ state: frame.state, from: frame.tick });
  }
  return out.map((part, at) => ({
    state: part.state,
    ticks: Math.max(0, (out[at + 1]?.from ?? end) - part.from),
  }));
}

/**
 * Plays the game's round script on `files` headless; `NoRound` when the type has no script or
 * the game cannot be played.
 */
export function playRound(input: {
  readonly files: readonly OutputFile[];
  readonly elements: readonly Element[];
  readonly gameId: string;
  readonly target: Target;
  readonly script?: RoundScript;
}): RoundPlay | NoRound {
  const facts = roundFactsOf(input.elements, input.gameId);
  if (facts === undefined) return { reason: 'failed', message: 'The game could not be read.' };
  const script = input.script ?? roundScriptFor(facts.type);
  if (script === undefined) return { reason: 'no-script', type: facts.type };
  try {
    const files = simFiles(input.files);
    files.set('data/minecraft/tags/block/beds.json', JSON.stringify({ values: BEDS }));
    const source = new LocalWorldSource({
      files,
      target: input.target as never,
      seed: 7,
      logLimit: 20_000,
      vanillaBlockstates: BED_STATES,
      games: { elements: [], templates: mineTemplatesOf(input.elements) },
    });
    const corner = cornerFor(focusOf(script, facts));
    source.functions.state.corner = corner;
    source.tick();
    const player = new RoundPlayer(source, script, facts);
    player.begin();
    const worldBefore = worldOf(source);
    const start = source.ticksRun;
    const frames: RoundFrame[] = [];
    const playing = new Set(script.players);
    let lastKey = '';
    // B890: once the round has been played, each player's hearts stay as the round ended them
    // (the hand-back puts the most health back when the round ends, B883).
    let endedHearts: ReadonlyMap<string, { hearts: number; health: number }> | null = null;
    let played = false;
    const snap = (force: boolean): void => {
      const tick = source.ticksRun - start;
      const state = stateName(
        source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts)),
      );
      // The script's practice players only: the preview's own player sits the round out.
      const players = source.practice
        .views()
        .filter((view) => playing.has(view.name))
        .map(
          (view): FramePlayer => ({
            name: view.name,
            hearts: Math.round(view.most / 2),
            health: Math.ceil(view.health / 2),
            out: !view.online || view.dead || view.gameMode === 'spectator',
            team: view.team,
            colour: view.colour,
            x: view.pos[0],
            z: view.pos[2],
          }),
        );
      if (state === 'playing') {
        played = true;
        endedHearts = new Map(
          players.map((one) => [one.name, { hearts: one.hearts, health: one.health }]),
        );
      }
      const shown =
        played && state !== 'playing' && endedHearts !== null
          ? players.map((one) => ({ ...one, ...endedHearts?.get(one.name) }))
          : players;
      const line = player.lines.at(-1);
      const key = JSON.stringify([
        state,
        line,
        player.caption,
        shown.map((one) => [one.hearts, one.out]),
      ]);
      if (!force && key === lastKey && tick % 20 !== 0) return;
      lastKey = key;
      frames.push({ tick, state, players: shown, line, caption: player.caption });
    };
    snap(true);
    for (let i = 0; i < ROUND_MAX_TICKS && !player.done; i += 1) {
      source.tick();
      player.afterTick();
      snap(false);
    }
    snap(true);
    const result = player.result();
    // B883: once the round is over (its ending shown), the world is handed back.
    const stateNow = (): RoundStateName =>
      stateName(source.functions.state.score(gameHolder(facts, 'state'), gameObjective(facts)));
    // Over once it waits or counts down to the next round (`next_round`).
    const over = (): boolean => stateNow() === 'waiting' || stateNow() === 'countdown';
    for (let i = 0; i < HAND_BACK_TICKS && result.won && !over(); i += 1) source.tick();
    const leftChanged =
      result.won && over()
        ? changedSince(worldBefore, worldOf(source), input.target.gameRules?.defaults ?? {})
        : null;
    player.stop();
    const kept = thinFrames(frames);
    return {
      frames: kept,
      won: result.won,
      winners: result.winners,
      lines: result.lines,
      ticks: result.ticks,
      strip: stripOf(kept, result.ticks),
      corner: { x: corner.x, z: corner.z },
      leftChanged,
    };
  } catch (error) {
    return { reason: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}

/** The most ticks the view waits after a won round for its ending to hand the world back. */
const HAND_BACK_TICKS = 400;

/** What a round must hand back, as the view compares it. */
export interface WorldNow {
  readonly border: string;
  readonly rules: ReadonlyMap<string, boolean | number>;
}

/** The border and the game rules of the world now. */
function worldOf(source: LocalWorldSource): WorldNow {
  const { border, gameRules } = source.functions.state.games;
  return {
    border: JSON.stringify([
      border.centre.x,
      border.centre.z,
      border.to,
      border.damage,
      border.buffer,
      border.warningDistance,
      border.warningTime,
    ]),
    rules: new Map(gameRules),
  };
}

/**
 * What is not as it was, in plain words. A game rule no command has set counts at its value on a
 * new world (`defaults`, the target's `GameRuleFacts.defaults`, B901; B903 in place of B890's
 * list in `@msm/sim`), so a rule a round turns and puts back reads as unchanged whether or not the
 * world set it first.
 */
export function changedSince(
  before: WorldNow,
  after: WorldNow,
  defaults: Readonly<Record<string, boolean | number>>,
): string[] {
  const out: string[] = [];
  if (before.border !== after.border) out.push('the border');
  const ruleIn = (rules: WorldNow['rules'], rule: string) => rules.get(rule) ?? defaults[rule];
  const names = new Set([...before.rules.keys(), ...after.rules.keys()]);
  if ([...names].some((rule) => ruleIn(before.rules, rule) !== ruleIn(after.rules, rule))) {
    out.push('game rules');
  }
  return out;
}

/** A player's dot and name in the scene, in scene units (blocks from the area's corner). */
export interface SceneMark {
  readonly name: string;
  /** Where the dot is drawn. */
  readonly x: number;
  readonly y: number;
  /** Where the name starts (its baseline's left end). */
  readonly labelX: number;
  readonly labelY: number;
}

/** The radius of a player's dot in the scene. */
export const DOT_RADIUS = 1.1;
/** The size of a player's name in the scene. */
export const LABEL_SIZE = 2.2;
/** About how wide a letter of a name is (the scene's font at {@link LABEL_SIZE}). */
const LETTER_WIDTH = 1.25;

/**
 * The scene's dots and names with none on top of another (B890): players standing together are
 * set around their spot, a dot's width apart, and a name that would cover another name moves
 * down a line, then up, until it is clear. Pure: the same players give the same marks.
 */
export function sceneMarks(
  players: readonly { readonly name: string; readonly x: number; readonly y: number }[],
): SceneMark[] {
  const gap = DOT_RADIUS * 2.2;
  const dots: { x: number; y: number }[] = [];
  for (const player of players) {
    let at = { x: player.x, y: player.y };
    for (let ring = 1, tries = 0; tries < 48; tries += 1) {
      if (dots.every((dot) => Math.hypot(dot.x - at.x, dot.y - at.y) >= gap)) break;
      const turn = (tries % 8) / 8;
      if (tries > 0 && tries % 8 === 0) ring += 1;
      at = {
        x: player.x + Math.cos(turn * 2 * Math.PI) * gap * ring,
        y: player.y + Math.sin(turn * 2 * Math.PI) * gap * ring,
      };
    }
    dots.push(at);
  }
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const meets = (a: (typeof boxes)[number], b: (typeof boxes)[number]): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  return players.map((player, i) => {
    const dot = dots[i] as { x: number; y: number };
    const w = Math.max(1, player.name.length) * LETTER_WIDTH;
    const h = LABEL_SIZE * 1.1;
    const left = dot.x + DOT_RADIUS + 0.4;
    let box = { x: left, y: dot.y + 0.6 - LABEL_SIZE, w, h };
    for (let step = 1; step <= 12 && boxes.some((one) => meets(one, box)); step += 1) {
      // Down a line, then up a line, then two down, and so on.
      const lines = Math.ceil(step / 2) * (step % 2 === 1 ? 1 : -1);
      box = { x: left, y: dot.y + 0.6 - LABEL_SIZE + lines * h, w, h };
    }
    boxes.push(box);
    return {
      name: player.name,
      x: dot.x,
      y: dot.y,
      labelX: box.x,
      labelY: box.y + LABEL_SIZE,
    };
  });
}

/** At most {@link MAX_FRAMES} pictures: the ones where something was said or changed first. */
function thinFrames(frames: readonly RoundFrame[]): RoundFrame[] {
  if (frames.length <= MAX_FRAMES) return [...frames];
  const keep = new Set<number>([0, frames.length - 1]);
  frames.forEach((frame, at) => {
    const before = frames[at - 1];
    if (before !== undefined && (before.line !== frame.line || before.state !== frame.state)) {
      keep.add(at);
    }
  });
  const step = Math.ceil(frames.length / MAX_FRAMES);
  for (let at = 0; at < frames.length && keep.size < MAX_FRAMES; at += step) keep.add(at);
  return [...keep].sort((a, b) => a - b).map((at) => frames[at] as RoundFrame);
}

/** Whether `value` is a played round. */
export function isRoundPlay(value: RoundPlay | NoRound): value is RoundPlay {
  return 'frames' in value;
}

/** "12 s", "1:05". */
export function ticksWords(ticks: number): string {
  const seconds = Math.round(ticks / 20);
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
