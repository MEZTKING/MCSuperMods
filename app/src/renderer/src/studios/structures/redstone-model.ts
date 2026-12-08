/**
 * Redstone in a building (plan brief B906, ADR 0138 D1): the model behind the Structure Studio's
 * **Redstone in this building** and the structure preview's **Run its redstone**.
 *
 * - {@link redstonePartsOf} lists a template's redstone parts by the target's facts
 *   (`TargetFacts.redstone.parts`), each with its plain name and its settings as plain choices
 *   ({@link settingsOf}: "Waits 2 ticks", "Takes away the side signal"); {@link withBlockState}
 *   writes one block's new state back into the template's palette and blocks (one undo step: the
 *   Studio writes the whole template through `onChange('', data)`).
 * - {@link RedstoneRun} runs the template in a silent sim area of its own (`@msm/sim`'s
 *   `SimWorld` and the signal engine, B902): the build is placed at once and settled with
 *   `RedstoneEngine.settle`, so each observer in it fires once as in the game (RL13); levers,
 *   buttons and plates are used by hand; the sources the user switched are kept when the
 *   template is edited and the run is made again ({@link RedstoneRun.kept}).
 * - {@link whatPowersWhat} finds what each source reaches by running the build twice, with the
 *   source and without it, and comparing the parts that act (lamps, doors, pistons...).
 *
 * - Since redstone part 2 (B1085): a part's missing properties take `@msm/sim`'s own defaults
 *   (`partProperties`), the template's item frames hang in the run, {@link whatPowersWhat} names
 *   a part powered from the block above it, {@link stickyCarries} lists what a slime or honey
 *   block carries, and {@link saidLine} says the area's edge as "Keeps going in Minecraft".
 *
 * Every number and block state property comes from the target's facts; nothing here is a
 * redstone constant. This module imports `@msm/sim`, so only lazy chunks import it (the section
 * and the run view), never the Studio's first-paint code.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import type { JsonObject, RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';
import {
  AREA_SIZE_X,
  AREA_SIZE_Y,
  AREA_SIZE_Z,
  type BlockPos,
  type BlockState,
  createRedstoneEngine,
  framesFromTemplate,
  PART_COVERAGE,
  PLAYER,
  parseSnbt,
  partProperties,
  type RedstoneEngine,
  type RedstoneEntity,
  RedstoneFactsIndex,
  type RedstoneProjectBlocks,
  resolveStructure,
  SimWorld,
} from '@msm/sim';
import { formatBlockState, type ParsedBlockState, parseBlockState } from '../../preview/structure';

type JsonRecord = { [key: string]: Json };

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

/** A position in the template, `[x, y, z]`. */
export type Pos = readonly [number, number, number];

/** `"x,y,z"` of a position. */
export const posKey = (pos: Pos): string => `${pos[0]},${pos[1]},${pos[2]}`;

/** "2, 0, 3": a position in words. */
export const posWords = (pos: Pos): string => `${pos[0]}, ${pos[1]}, ${pos[2]}`;

// -----------------------------------------------------------------------------------------------
// Reading the template.

/** One placed block of a template. */
export interface TemplateBlock {
  readonly pos: Pos;
  readonly state: ParsedBlockState;
  /** Its index in the template's `blocks`. */
  readonly index: number;
}

/** A template's size and its placed blocks (malformed tuples and bad palette entries skipped). */
export interface TemplateBlocks {
  readonly size: Pos;
  readonly blocks: readonly TemplateBlock[];
}

/** Reads a template's size and blocks (the same JSON shape `preview/structure.ts` reads). */
export function templateBlocksOf(data: unknown): TemplateBlocks {
  const template = isRecord(data) ? data : {};
  const axes = Array.isArray(template.size) ? template.size : [];
  const axis = (i: number): number => {
    const n = axes[i];
    return isInt(n) && n > 0 ? n : 1;
  };
  const size: Pos = [axis(0), axis(1), axis(2)];
  const palette = (Array.isArray(template.palette) ? template.palette : []).map((entry) =>
    typeof entry === 'string' ? parseBlockState(entry) : null,
  );
  const blocks: TemplateBlock[] = [];
  const taken = new Set<string>();
  (Array.isArray(template.blocks) ? template.blocks : []).forEach((tuple, index) => {
    if (!Array.isArray(tuple) || tuple.length !== 4 || !tuple.every(isInt)) return;
    const [x, y, z, at] = tuple as [number, number, number, number];
    const state = palette[at];
    if (state === null || state === undefined) return;
    if (x < 0 || y < 0 || z < 0 || x >= size[0] || y >= size[1] || z >= size[2]) return;
    const key = `${x},${y},${z}`;
    if (taken.has(key)) return;
    taken.add(key);
    blocks.push({ pos: [x, y, z], state, index });
  });
  return { size, blocks };
}

// -----------------------------------------------------------------------------------------------
// The parts.

/** The family of each vanilla part block, by its full id. */
export function familiesOf(facts: RedstoneFacts): ReadonlyMap<string, RedstonePartFamily> {
  const out = new Map<string, RedstonePartFamily>();
  for (const [family, part] of Object.entries(facts.parts) as [
    RedstonePartFamily,
    RedstoneFacts['parts'][RedstonePartFamily],
  ][]) {
    for (const block of part.blocks) out.set(`minecraft:${block}`, family);
  }
  return out;
}

/**
 * The families that are no redstone part of a building on their own (honey and slime only stick
 * to pistons; a command block has its own section): a template holding only these has no
 * Redstone section and no **Run its redstone**.
 */
const NOT_ON_THEIR_OWN: ReadonlySet<RedstonePartFamily> = new Set([
  'sticky',
  'command_block',
  'jukebox',
  'shelf',
  'copper_golem_statue',
]);

/** How a part can be used by hand in the run. */
export type PartUse = 'switch' | 'press' | 'stand';

/** One redstone part of a template. */
export interface RedstonePart {
  readonly pos: Pos;
  readonly state: ParsedBlockState;
  readonly family: RedstonePartFamily;
  /** Its index in the template's `blocks`. */
  readonly index: number;
  /** Its name in words, without an article ("redstone lamp", "oak door"). */
  readonly words: string;
  /** How the user uses it in the run, if they can. */
  readonly use?: PartUse;
}

const USES: Partial<Record<RedstonePartFamily, PartUse>> = {
  lever: 'switch',
  button: 'press',
  plate: 'stand',
};

/** A block id in words ("redstone_wire" is "redstone dust"). */
export function blockWords(name: string): string {
  const id = name.includes(':') ? name.slice(name.indexOf(':') + 1) : name;
  if (id === 'redstone_wire') return 'redstone dust';
  if (id === 'redstone_wall_torch') return 'redstone torch';
  return id.replace(/_/g, ' ');
}

/** "a lever", "an oak door". */
export function withArticle(words: string): string {
  return /^[aeiou]/.test(words) ? `an ${words}` : `a ${words}`;
}

/** The redstone parts of a template, in the order of its blocks (bottom up, then by z and x). */
export function redstonePartsOf(data: unknown, facts: RedstoneFacts): RedstonePart[] {
  const families = familiesOf(facts);
  const parts: RedstonePart[] = [];
  for (const block of templateBlocksOf(data).blocks) {
    const family = families.get(block.state.name);
    if (family === undefined) continue;
    const use = USES[family];
    parts.push({
      pos: block.pos,
      state: block.state,
      family,
      index: block.index,
      words: blockWords(block.state.name),
      ...(use === undefined ? {} : { use }),
    });
  }
  return parts.sort((a, b) => a.pos[1] - b.pos[1] || a.pos[2] - b.pos[2] || a.pos[0] - b.pos[0]);
}

/** Whether the template holds a redstone part worth running and explaining. */
export function hasRedstone(data: unknown, facts: RedstoneFacts | undefined): boolean {
  if (facts === undefined) return false;
  return redstonePartsOf(data, facts).some((part) => !NOT_ON_THEIR_OWN.has(part.family));
}

/** The margin of air the run keeps round the building (pistons push into it), per side. */
const MARGIN = 2;

/** Whether a template of `size` runs in Try it's area (48 by 32 by 48 blocks). */
export function fitsTheArea(size: Pos): boolean {
  return size[0] <= AREA_SIZE_X && size[1] <= AREA_SIZE_Y && size[2] <= AREA_SIZE_Z;
}

/** The sentence for a building too big to run. */
export function tooBigSentence(size: Pos): string {
  return `This building is ${size[0]} by ${size[1]} by ${size[2]} blocks, bigger than Try it's area (${AREA_SIZE_X} by ${AREA_SIZE_Y} by ${AREA_SIZE_Z}), so its redstone does not run here.`;
}

// -----------------------------------------------------------------------------------------------
// Settings as plain choices.

/** One choice of a setting. */
export interface SettingChoice {
  readonly value: string;
  readonly words: string;
}

/** A part's setting: one block state property with its choices in words. */
export interface PartSetting {
  /** The block state property it writes. */
  readonly property: string;
  /** The picker's label. */
  readonly label: string;
  readonly choices: readonly SettingChoice[];
  /** The value now (the template's, or the game's default when it names none). */
  readonly value: string;
}

const DIRECTION_WORDS: Readonly<Record<string, string>> = {
  north: 'north',
  south: 'south',
  east: 'east',
  west: 'west',
  up: 'up',
  down: 'down',
};

const OPPOSITE: Readonly<Record<string, string>> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  up: 'down',
  down: 'up',
};

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The facing picker of each family that has one worth changing, with its words. */
const FACING: Partial<Record<RedstonePartFamily, { label: string; words(dir: string): string }>> = {
  // A diode's `facing` names the side its input comes from (B902's repeater part).
  repeater: { label: 'Sends its signal', words: (dir) => `To the ${OPPOSITE[dir] ?? dir}` },
  comparator: { label: 'Sends its signal', words: (dir) => `To the ${OPPOSITE[dir] ?? dir}` },
  observer: { label: 'Watches', words: (dir) => `The block to the ${DIRECTION_WORDS[dir] ?? dir}` },
  piston: {
    label: 'Pushes',
    words: (dir) =>
      dir === 'up' || dir === 'down' ? `${dir[0]?.toUpperCase()}${dir.slice(1)}` : `To the ${dir}`,
  },
  dropper: {
    label: 'Drops things',
    words: (dir) =>
      dir === 'up' || dir === 'down' ? `${dir[0]?.toUpperCase()}${dir.slice(1)}` : `To the ${dir}`,
  },
  dispenser: {
    label: 'Shoots',
    words: (dir) =>
      dir === 'up' || dir === 'down' ? `${dir[0]?.toUpperCase()}${dir.slice(1)}` : `To the ${dir}`,
  },
  hopper: { label: 'Passes items', words: (dir) => (dir === 'down' ? 'Down' : `To the ${dir}`) },
};

/** The settings of a part as plain pickers (none for a part with nothing to set). */
export function settingsOf(part: RedstonePart, facts: RedstoneFacts): PartSetting[] {
  const values = facts.parts[part.family].properties;
  const has = (property: string): readonly string[] | undefined =>
    values[property] !== undefined && part.state.properties[property] !== undefined
      ? values[property]
      : undefined;
  const now = (property: string, fallback: string): string =>
    part.state.properties[property] ?? fallback;
  const out: PartSetting[] = [];
  if (part.family === 'repeater') {
    const delays = values.delay ?? [];
    out.push({
      property: 'delay',
      label: 'Waits',
      value: now('delay', delays[0] ?? '1'),
      choices: delays.map((value) => {
        const ticks = facts.timing.repeater[Number(value) as 1 | 2 | 3 | 4] ?? Number(value) * 2;
        return { value, words: `Waits ${plural(ticks, 'tick')}` };
      }),
    });
  }
  if (part.family === 'comparator' && values.mode !== undefined) {
    out.push({
      property: 'mode',
      label: 'What it does',
      value: now('mode', 'compare'),
      choices: values.mode.map((value) => ({
        value,
        words:
          value === 'subtract'
            ? 'Takes away the side signal'
            : 'Passes the back signal when it is not weaker than the side',
      })),
    });
  }
  if (part.family === 'lever' && values.powered !== undefined) {
    out.push({
      property: 'powered',
      label: 'Starts',
      value: now('powered', 'false'),
      choices: [
        { value: 'false', words: 'Off' },
        { value: 'true', words: 'On' },
      ],
    });
  }
  if (part.family === 'daylight_detector' && values.inverted !== undefined) {
    out.push({
      property: 'inverted',
      label: 'Gives a signal',
      value: now('inverted', 'false'),
      choices: [
        { value: 'false', words: 'By day' },
        { value: 'true', words: 'At night' },
      ],
    });
  }
  if (part.family === 'note_block' && values.note !== undefined) {
    out.push({
      property: 'note',
      label: 'Plays',
      value: now('note', '0'),
      choices: values.note.map((value) => ({ value, words: `Note ${Number(value) + 1} of 25` })),
    });
  }
  const facing = FACING[part.family];
  const directions = has('facing');
  if (facing !== undefined && directions !== undefined) {
    out.push({
      property: 'facing',
      label: facing.label,
      value: now('facing', directions[0] ?? 'north'),
      choices: directions.map((value) => ({ value, words: facing.words(value) })),
    });
  }
  return out;
}

/** What a part powered from above also does (quasi-connectivity, ADR 0138 D7). */
export const FROM_ABOVE_SENTENCE =
  'It is also powered from the block above it, once a block next to it changes.';

/**
 * A sentence on what a part does, for its row ("Waits, then passes the signal on"); with the
 * facts, a piston, dropper or dispenser also says it is powered from the block above it (D7).
 */
export function partSentence(part: RedstonePart, facts?: RedstoneFacts): string {
  const own = familySentence(part);
  return facts !== undefined && quasiFamilies(facts).includes(part.family)
    ? `${own} ${FROM_ABOVE_SENTENCE}`
    : own;
}

/** The families powered from the block above them on this target (as `RedstoneFactsIndex` reads). */
export function quasiFamilies(facts: RedstoneFacts): readonly RedstonePartFamily[] {
  const quasi = facts.quasiConnectivity;
  return quasi.pistonsPoweredFromAbove ? (quasi.parts ?? []) : [];
}

function familySentence(part: RedstonePart): string {
  switch (part.family) {
    case 'sticky':
      return 'Takes the blocks touching it along when a piston moves it.';
    case 'dust':
      return 'Carries a signal, one weaker with each block.';
    case 'torch':
      return 'Gives a signal until the block it stands on gets one.';
    case 'repeater':
      return 'Passes the signal on at full strength after a wait.';
    case 'comparator':
      return 'Compares two signals, or reads how full a container is.';
    case 'observer':
      return 'Gives a short pulse when the block it watches changes.';
    case 'piston':
      return 'Pushes the blocks in front of it while it has a signal.';
    case 'lever':
      return 'A switch: on until you switch it off.';
    case 'button':
      return 'Gives a short signal when pressed.';
    case 'plate':
      return 'Gives a signal while something stands on it.';
    case 'lamp':
    case 'copper_bulb':
      return 'Lights up with a signal.';
    case 'door':
    case 'trapdoor':
    case 'fence_gate':
      return 'Opens with a signal.';
    case 'note_block':
      return 'Plays its note when a signal comes.';
    case 'hopper':
      return 'Stops passing items while it has a signal.';
    case 'dropper':
    case 'dispenser':
      return 'Fires once each time a signal comes.';
    case 'daylight_detector':
      return 'Gives a signal by the light of the sky.';
    case 'redstone_block':
      return 'Always gives a full signal.';
    case 'trapped_chest':
      return 'Gives a signal while it is open.';
    case 'tripwire':
      return 'Gives a signal while something crosses the string.';
    default:
      return 'Takes part in the redstone.';
  }
}

/**
 * The template with the block at `index` of its `blocks` set to `state` (its palette entry reused
 * when one equals it, else added at the end; the old entry taken out when nothing uses it any
 * more). The rest of the template is kept as it is.
 */
export function withBlockState(data: Json, index: number, state: ParsedBlockState): Json {
  const template = isRecord(data) ? data : {};
  const palette = Array.isArray(template.palette) ? [...template.palette] : [];
  const blocks = Array.isArray(template.blocks) ? [...template.blocks] : [];
  const tuple = blocks[index];
  if (!Array.isArray(tuple) || tuple.length !== 4) return data;
  const text = formatBlockState(state);
  let at = palette.findIndex((entry) => {
    if (typeof entry !== 'string') return false;
    const parsed = parseBlockState(entry);
    return parsed !== null && formatBlockState(parsed) === text;
  });
  if (at < 0) {
    at = palette.length;
    palette.push(text);
  }
  const before = tuple[3];
  blocks[index] = [tuple[0] as Json, tuple[1] as Json, tuple[2] as Json, at];
  // The old palette entry is taken out when no block uses it any more (the later ones move up).
  const used =
    !isInt(before) ||
    before === at ||
    blocks.some((block) => Array.isArray(block) && block[3] === before);
  if (used) return { ...template, palette, blocks };
  palette.splice(before, 1);
  const moved = blocks.map((block) =>
    Array.isArray(block) && isInt(block[3]) && block[3] > before
      ? [block[0] as Json, block[1] as Json, block[2] as Json, block[3] - 1]
      : block,
  );
  return { ...template, palette, blocks: moved };
}

/** A part's state with one property set. */
export function withProperty(
  part: RedstonePart,
  property: string,
  value: string,
): ParsedBlockState {
  return { name: part.state.name, properties: { ...part.state.properties, [property]: value } };
}

// -----------------------------------------------------------------------------------------------
// Sentences.

/** Strips a note's reference in brackets ("(RL8)", "(B913)"): the words stay plain. */
const withoutRefs = (text: string): string => text.replace(/\s*\([^)]*\)/g, '').trim();

/** "Only in Minecraft" sentences for the families of the parts that are only said. */
export function onlyInMinecraftLines(parts: readonly RedstonePart[]): string[] {
  const seen = new Set<RedstonePartFamily>();
  const out: string[] = [];
  for (const part of parts) {
    if (seen.has(part.family)) continue;
    seen.add(part.family);
    const said = PART_COVERAGE[part.family]?.said;
    if (said === undefined) continue;
    const text = withoutRefs(said);
    out.push(`Only in Minecraft: ${text.charAt(0).toLowerCase()}${text.slice(1)}.`);
  }
  return out;
}

/** The heading of a line about the area's edge (RL14): what reaches it keeps going in the game. */
export const KEEPS_GOING = 'Keeps going in Minecraft';

/**
 * One of the engine's "only in Minecraft" notes as the run shows it: a note about the area's edge
 * (a push or a flow that reaches it, RL14) reads "Keeps going in Minecraft: …", any other
 * "Only in Minecraft: …"; the references in brackets go.
 */
export function saidLine(what: string): string {
  const text = withoutRefs(what);
  const heading = /edge of the area/i.test(text) ? KEEPS_GOING : 'Only in Minecraft';
  return `${heading}: ${text.charAt(0).toLowerCase()}${text.slice(1)}.`;
}

/**
 * F2's sentence when the build works differently by place in Minecraft (the spike's R22: the
 * daylight detector follows the game's clock; which string of a tripwire shows its signal
 * depends on what crosses it), or `undefined`.
 */
export function placeSentence(parts: readonly RedstonePart[]): string | undefined {
  const families = new Set(parts.map((part) => part.family));
  const why: string[] = [];
  if (families.has('daylight_detector')) why.push('a daylight detector follows the game’s clock');
  if (families.has('tripwire'))
    why.push('which piece of string shows the signal depends on what crosses it');
  if (why.length === 0) return undefined;
  return `Works differently by place in Minecraft: ${why.join('; ')}. The run here keeps one fixed order.`;
}

// -----------------------------------------------------------------------------------------------
// The run.

/**
 * A part's state with the properties the template leaves out set to the game's defaults (a
 * structure saved by the game names every property; one written by hand may not).
 */
export function completeState(
  state: ParsedBlockState,
  family: RedstonePartFamily | undefined,
  facts: RedstoneFacts,
): BlockState {
  // The defaults are `@msm/sim`'s own (`partProperties`, B1085), the ones Try it places with.
  const known = family === undefined ? undefined : partProperties(facts, state.name);
  if (known === undefined) return { name: state.name, properties: { ...state.properties } };
  const properties: Record<string, string> = {};
  for (const [name, value] of Object.entries(known.defaults)) {
    properties[name] = state.properties[name] ?? value;
  }
  for (const [name, value] of Object.entries(state.properties)) properties[name] ??= value;
  return { name: state.name, properties };
}

/** A source the user switched in a run, kept where it still stands when the run is made again. */
export interface KeptSource {
  /** The block's id: kept only while the same block stands there. */
  readonly name: string;
  /** `switch`: the lever is on; `stand`: someone stands on the plate. */
  readonly use: 'switch' | 'stand';
  readonly on: boolean;
}

/** The sources a run keeps, by template position (`"x,y,z"`). */
export type KeptSources = ReadonlyMap<string, KeptSource>;

/** Options of {@link RedstoneRun}. */
export interface RedstoneRunOptions {
  readonly facts: RedstoneFacts;
  /** The template's data. */
  readonly data: unknown;
  /** The mod, for its own blocks that give a signal (`msm:redstone` `emit`). */
  readonly project?: Project;
  /** The sources switched in the run before (see {@link RedstoneRun.kept}). */
  readonly keep?: KeptSources;
  /** Leaves a block out of the build (what powers what runs a build without a source). */
  readonly without?: string;
}

/** The weak signal each of the mod's own blocks gives (`msm:redstone` `emit`), by block id. */
function projectEmitters(project: Project | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements) {
      if (element.kind !== 'msm:block' || !isRecord(element.data)) continue;
      const components = isRecord(element.data.components) ? element.data.components : {};
      const redstone = components['msm:redstone'];
      if (!isRecord(redstone) || typeof redstone.emit !== 'number' || redstone.emit <= 0) continue;
      out.set(element.id, Math.min(15, Math.floor(redstone.emit)));
    }
  }
  return out;
}

/** One block of the run's area, in area coordinates. */
export interface RunBlock {
  readonly pos: BlockPos;
  readonly state: BlockState;
}

/**
 * A template running in a silent sim area of its own (see the file's comment). Positions in the
 * area are the template's moved by {@link offset} (a margin of air round it for pistons).
 */
export class RedstoneRun {
  readonly facts: RedstoneFacts;
  readonly world: SimWorld;
  readonly engine: RedstoneEngine;
  /** Where the template's `0, 0, 0` is in the area. */
  readonly offset: BlockPos;
  /** The template's size. */
  readonly size: Pos;
  /** The parts of the template. */
  readonly parts: readonly RedstonePart[];
  /** Ticks run since the build was placed. */
  ticks = 0;
  /** What happened, in plain lines (newest last; at most 40 kept). */
  readonly lines: string[] = [];
  /** What the run met that happens only in Minecraft, once each. */
  readonly said: string[] = [];
  private readonly families: ReadonlyMap<string, RedstonePartFamily>;
  private readonly standing = new Map<string, RedstoneEntity>();
  private readonly switched = new Map<string, KeptSource>();

  constructor(options: RedstoneRunOptions) {
    this.facts = options.facts;
    this.families = familiesOf(options.facts);
    const { size, blocks } = templateBlocksOf(options.data);
    this.size = size;
    this.parts = redstonePartsOf(options.data, options.facts);
    const mx = Math.max(0, Math.min(MARGIN, Math.floor((AREA_SIZE_X - size[0]) / 2)));
    const mz = Math.max(0, Math.min(MARGIN, Math.floor((AREA_SIZE_Z - size[2]) / 2)));
    const my = Math.max(0, Math.min(MARGIN, AREA_SIZE_Y - size[1]));
    this.offset = { x: mx, y: 0, z: mz };
    this.world = new SimWorld(
      Math.min(AREA_SIZE_X, size[0] + 2 * mx),
      Math.min(AREA_SIZE_Y, size[1] + my),
      Math.min(AREA_SIZE_Z, size[2] + 2 * mz),
    );
    // The build is placed at once: every block set, then settled as the game settles a build
    // placed by a structure block (observers fire once, RL13; B902's `settle`).
    const placed: BlockPos[] = [];
    for (const block of blocks) {
      if (options.without === posKey(block.pos)) continue;
      const pos = this.toArea(block.pos);
      const state = completeState(block.state, this.families.get(block.state.name), this.facts);
      if (state.name === 'minecraft:air' || state.name === 'minecraft:structure_void') continue;
      if (this.world.set(pos, state)) placed.push(pos);
    }
    const template = isRecord(options.data) ? options.data : {};
    for (const entry of Array.isArray(template.block_entities) ? template.block_entities : []) {
      if (!isRecord(entry) || !Array.isArray(entry.pos) || typeof entry.nbt !== 'string') continue;
      const [x, y, z] = entry.pos;
      if (!isInt(x) || !isInt(y) || !isInt(z)) continue;
      try {
        const nbt = parseSnbt(entry.nbt);
        if (isRecord(nbt)) this.world.setBlockEntity(this.toArea([x, y, z]), nbt as JsonObject);
      } catch {
        // A block entity that does not read is left out of the run.
      }
    }
    const emitters = projectEmitters(options.project);
    const project: RedstoneProjectBlocks = { emit: (state) => emitters.get(state.name) };
    this.engine = createRedstoneEngine({
      facts: this.facts,
      world: this.world,
      startTick: 0,
      entities: () => [...this.standing.values()],
      timeOfDay: () => 6000,
      log: {
        info: (text) => {
          this.lines.push(text);
          if (this.lines.length > 40) this.lines.splice(0, this.lines.length - 40);
        },
        onlyInMinecraft: (what) => {
          if (!this.said.includes(what)) this.said.push(what);
        },
      },
      project,
    });
    this.engine.settle?.(placed);
    // The template's item frames hang as `place template` hangs them: quietly, read by a
    // comparator only once a neighbour update reaches it (R35, B1080).
    for (const frame of framesFromTemplate(options.data, this.offset)) {
      if (this.world.inBounds(frame.pos)) this.engine.hangFrame?.(frame, { quiet: true });
    }
    for (const [key, kept] of options.keep ?? []) this.restore(key, kept);
  }

  /** A template position in the area. */
  toArea(pos: Pos): BlockPos {
    return { x: pos[0] + this.offset.x, y: pos[1] + this.offset.y, z: pos[2] + this.offset.z };
  }

  /** An area position in the template (it may lie outside it, in the margin). */
  toTemplate(pos: BlockPos): Pos {
    return [pos.x - this.offset.x, pos.y - this.offset.y, pos.z - this.offset.z];
  }

  /** The block at a template position now, or `null` for air. */
  stateAt(pos: Pos): BlockState | null {
    return this.world.get(this.toArea(pos));
  }

  /** The strength a part shows (dust's power, a comparator's output). */
  strengthAt(pos: Pos): number {
    return this.engine.strengthOf(this.toArea(pos));
  }

  /** Every block of the area now, in area coordinates. */
  blocks(): RunBlock[] {
    return [...this.world.blocks()].map(({ pos, state }) => ({ pos, state }));
  }

  /** Runs one game tick: the facts' phases in order. */
  step(): void {
    for (const phase of this.facts.phases) this.engine.tick(phase);
    this.ticks += 1;
  }

  /** How the user uses the part at a template position, or `undefined` for nothing. */
  useOf(pos: Pos): PartUse | undefined {
    const state = this.stateAt(pos);
    if (state === null) return undefined;
    const family = this.families.get(state.name);
    return family === undefined ? undefined : USES[family];
  }

  /** Whether someone stands on the plate at a template position. */
  standsOn(pos: Pos): boolean {
    return this.standing.has(posKey(pos));
  }

  /**
   * Uses the part at a template position by hand: a lever is switched, a button pressed, a plate
   * stood on (or stepped off). Returns whether anything was used.
   */
  use(pos: Pos): boolean {
    const use = this.useOf(pos);
    const state = this.stateAt(pos);
    if (use === undefined || state === null) return false;
    const key = posKey(pos);
    if (use === 'stand') {
      const on = !this.standing.has(key);
      this.stand(pos, on);
      this.switched.set(key, { name: state.name, use: 'stand', on });
      return true;
    }
    const taken = this.engine.use(this.toArea(pos), PLAYER);
    if (taken && use === 'switch') {
      const now = this.stateAt(pos);
      this.switched.set(key, {
        name: state.name,
        use: 'switch',
        on: now?.properties.powered === 'true',
      });
    }
    return taken;
  }

  /** The sources the user switched, to keep when the run is made again after an edit. */
  kept(): KeptSources {
    return new Map(this.switched);
  }

  private stand(pos: Pos, on: boolean): void {
    const key = posKey(pos);
    if (!on) {
      this.standing.delete(key);
      return;
    }
    const at = this.toArea(pos);
    // A player's box (0.6 wide, 1.8 high) standing on the plate.
    this.standing.set(key, {
      kind: 'player',
      box: [at.x + 0.2, at.y, at.z + 0.2, at.x + 0.8, at.y + 1.8, at.z + 0.8],
    });
  }

  /** Puts back a source the user switched, where the same block still stands. */
  private restore(key: string, kept: KeptSource): void {
    const pos = key.split(',').map(Number) as [number, number, number];
    const state = this.stateAt(pos);
    if (state === null || state.name !== kept.name) return;
    if (kept.use === 'stand') {
      this.stand(pos, kept.on);
      this.switched.set(key, kept);
      return;
    }
    if ((state.properties.powered === 'true') !== kept.on)
      this.engine.use(this.toArea(pos), PLAYER);
    this.switched.set(key, kept);
  }
}

// -----------------------------------------------------------------------------------------------
// What powers what.

/** The families that act on a signal (what a source can be said to reach). */
const ACTORS: ReadonlySet<RedstonePartFamily> = new Set([
  'lamp',
  'copper_bulb',
  'door',
  'trapdoor',
  'fence_gate',
  'piston',
  'note_block',
  'hopper',
  'dropper',
  'dispenser',
  'tnt',
  'rail',
  'bell',
  'crafter',
  'command_block',
]);

/** The families that are sources worth a line. */
const SOURCES: ReadonlySet<RedstonePartFamily> = new Set([
  'lever',
  'button',
  'plate',
  'redstone_block',
]);

/** A source and the parts it reaches. */
export interface PowerLink {
  readonly source: RedstonePart;
  readonly reaches: readonly RedstonePart[];
  /**
   * The reached parts (by `"x,y,z"`) that the source powers from the block above them
   * (quasi-connectivity, D7): they got no signal themselves while the block above them did.
   */
  readonly fromAbove?: ReadonlySet<string>;
}

/** How long each run of {@link whatPowersWhat} lasts, in ticks. */
const LINK_TICKS = 60;
/** At most this many sources are followed. */
const LINK_SOURCES = 16;

/**
 * What each source reaches: the build is run with the source used (a lever switched, a button
 * pressed, a plate stood on) or, for a redstone block, without it, and the acting parts that
 * differ at any tick from the plain run are what it reaches. Empty for a building too big to run.
 */
export function whatPowersWhat(
  data: unknown,
  facts: RedstoneFacts,
  project?: Project,
): PowerLink[] {
  const parts = redstonePartsOf(data, facts);
  if (!fitsTheArea(templateBlocksOf(data).size)) return [];
  const actors = parts.filter((part) => ACTORS.has(part.family));
  const sources = parts.filter((part) => SOURCES.has(part.family)).slice(0, LINK_SOURCES);
  if (actors.length === 0 || sources.length === 0)
    return sources.map((source) => ({ source, reaches: [] }));
  const quasi = new Set(quasiFamilies(facts));
  const record = (run: RedstoneRun, above?: Set<string>): string[] => {
    const out: string[] = [];
    for (let tick = 0; tick < LINK_TICKS; tick++) {
      run.step();
      if (above !== undefined) {
        for (const part of actors) {
          if (!quasi.has(part.family)) continue;
          const at = run.toArea(part.pos);
          const up = { x: at.x, y: at.y + 1, z: at.z };
          if (!run.world.inBounds(up)) continue;
          if (run.engine.signalAt(at) === 0 && run.engine.signalAt(up) > 0) {
            above.add(posKey(part.pos));
          }
        }
      }
      out.push(
        actors
          .map((part) => {
            const state = run.stateAt(part.pos);
            return state === null ? '-' : formatBlockState(state);
          })
          .join('|'),
      );
    }
    return out;
  };
  const base = { facts, data, ...(project === undefined ? {} : { project }) };
  const plain = record(new RedstoneRun(base));
  return sources.map((source) => {
    let run: RedstoneRun;
    if (source.family === 'redstone_block') {
      run = new RedstoneRun({ ...base, without: posKey(source.pos) });
    } else {
      run = new RedstoneRun(base);
      run.use(source.pos);
    }
    const above = new Set<string>();
    const seen = record(run, above);
    const reaches = actors.filter((_, i) =>
      seen.some((line, tick) => line.split('|')[i] !== plain[tick]?.split('|')[i]),
    );
    const fromAbove = new Set(
      reaches.map((part) => posKey(part.pos)).filter((key) => above.has(key)),
    );
    return { source, reaches, ...(fromAbove.size > 0 ? { fromAbove } : {}) };
  });
}

/** One block a slime or honey block carries, in template coordinates. */
export interface CarriedBlock {
  readonly pos: Pos;
  readonly name: string;
}

/** What a slime or honey block of a building carries when a piston pushes it. */
export interface StickyCarry {
  readonly sticky: RedstonePart;
  /** The piston that pushes it, or `undefined` when no piston of the building moves it. */
  readonly piston?: RedstonePart;
  /** The blocks touching it that move with it (itself left out). */
  readonly carries: readonly CarriedBlock[];
}

const NEIGHBOURS: readonly Pos[] = [
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
  [-1, 0, 0],
  [1, 0, 0],
];
const FACINGS = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

/**
 * What each slime or honey block of a building carries (ADR 0138 D17): the building is placed as
 * **Run its redstone** places it, each retracted piston's push is worked out by the engine's own
 * resolver (`resolveStructure`, the measured sticking rules), and a sticky block in a push lists
 * the blocks touching it that move with it. A sticky block no piston moves carries nothing yet.
 */
export function stickyCarries(data: unknown, facts: RedstoneFacts): StickyCarry[] {
  const parts = redstonePartsOf(data, facts);
  const stickies = parts.filter((part) => part.family === 'sticky');
  if (stickies.length === 0 || !fitsTheArea(templateBlocksOf(data).size)) {
    return stickies.map((sticky) => ({ sticky, carries: [] }));
  }
  const run = new RedstoneRun({ facts, data });
  const index = new RedstoneFactsIndex(facts);
  const world = {
    facts: index,
    get: (at: BlockPos) => (run.world.inBounds(at) ? run.world.get(at) : null),
    inBounds: (at: BlockPos) => run.world.inBounds(at),
  };
  const found = new Map<string, StickyCarry>();
  for (const piston of parts) {
    if (piston.family !== 'piston') continue;
    const state = run.stateAt(piston.pos);
    if (state === null || state.properties.extended === 'true') continue;
    const facing = FACINGS.indexOf(state.properties.facing as (typeof FACINGS)[number]);
    if (facing < 0) continue;
    const plan = resolveStructure(
      world,
      run.toArea(piston.pos),
      facing as Parameters<typeof resolveStructure>[2],
      true,
    );
    if (!plan.ok) continue;
    const moved = new Map(plan.moves.map((one) => [posKey(run.toTemplate(one.from)), one]));
    for (const sticky of stickies) {
      const key = posKey(sticky.pos);
      if (!moved.has(key) || found.has(key)) continue;
      const carries: CarriedBlock[] = [];
      for (const d of NEIGHBOURS) {
        const next: Pos = [sticky.pos[0] + d[0], sticky.pos[1] + d[1], sticky.pos[2] + d[2]];
        const one = moved.get(posKey(next));
        if (one !== undefined) carries.push({ pos: next, name: blockWords(one.state.name) });
      }
      found.set(key, { sticky, piston, carries });
    }
  }
  return stickies.map((sticky) => found.get(posKey(sticky.pos)) ?? { sticky, carries: [] });
}

/** "Carries the observer at 1, 2, 0 and the stone at 2, 1, 0 when the piston at 0, 1, 0 pushes it." */
export function carrySentence(carry: StickyCarry): string {
  if (carry.piston === undefined) {
    return 'No piston of this building moves it yet: it carries nothing here.';
  }
  const by = `when the ${carry.piston.words} at ${posWords(carry.piston.pos)} pushes it`;
  if (carry.carries.length === 0) return `Carries nothing else ${by}.`;
  const names = carry.carries.map((one) => `the ${one.name} at ${posWords(one.pos)}`);
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Carries ${list} ${by}.`;
}

/** "The lever at 1, 0, 2 reaches the redstone lamp at 4, 0, 2." */
export function linkSentence(link: PowerLink): string {
  const from = `The ${link.source.words} at ${posWords(link.source.pos)}`;
  if (link.reaches.length === 0) return `${from} reaches nothing that acts on a signal yet.`;
  const names = link.reaches.map(
    (part) =>
      `the ${part.words} at ${posWords(part.pos)}${link.fromAbove?.has(posKey(part.pos)) === true ? ' (powered from the block above it)' : ''}`,
  );
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${from} reaches ${list}.`;
}
