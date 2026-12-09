/**
 * Block sounds in Try it (ADR 0147 D8 as amended by A2; B1164).
 *
 * - **Placing, breaking, stepping, falling.** A vanilla state plays the events of its measured
 *   sound type (`VanillaStateFacts.sounds`: per state, so a cracked decorated pot sounds
 *   cracked); a project block plays its own `block_sounds` where given and its `sound_type`'s
 *   (default `stone`, a portal's `glass`) for the rest, at the own volume and pitch where given,
 *   else the type's. `minecraft:intentionally_empty`, an event the type leaves out and a block
 *   with no type (water, lava, bubble columns) are silent.
 * - **Opening and closing, pressing and letting go.** Doors, trapdoors, fence gates, buttons and
 *   levers sound when their `open` or `powered` property flips, whoever flips it (a hand, the
 *   redstone engine, a command), as the game does; a door's upper half is silent so one door
 *   sounds once. A project block's own set type sounds win; otherwise the event is named by the
 *   host ({@link NameUseSound}: the set type's events are not a target fact, so the app names them
 *   from the user's own `sounds.json`). Containers sound when their screen opens and closes: a
 *   project container's `open_sound` and `close_sound`, else the target's container sounds; a
 *   vanilla container by the host's naming.
 *
 * Pure and deterministic: no DOM and no randomness. The volume and pitch of an action are the
 * type's own (the brief's rule), but footsteps and landings, which the game plays quieter, are
 * scaled by {@link STEP_VOLUME}, {@link FALL_VOLUME} and {@link FALL_PITCH} (about right, TL6).
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import {
  type BlockSoundFacts,
  blockSoundsOf,
  readJsonFile,
  setTypeOf,
} from '../blocks/catalogue.js';
import type { SoundTypeFacts, VanillaStateFacts } from '../blocks/state-facts.js';
import type { BlockPos, BlockState, SimEffect, SimFiles, SimOrigin, WorldEvent } from '../types.js';

/** The event the game leaves silent on purpose (a sound type's empty events, A2). */
export const SILENT_EVENT = 'minecraft:intentionally_empty';
/** A footstep's share of the type's volume (about right). */
export const STEP_VOLUME = 0.15;
/** A landing's share of the type's volume (about right). */
export const FALL_VOLUME = 0.5;
/** A landing's share of the type's pitch (about right). */
export const FALL_PITCH = 0.75;
/** A project block's sound type without `sound_type` (the format's default). */
export const DEFAULT_SOUND_TYPE = 'stone';
/** A project portal's sound type without `sound_type` (the format's default). */
export const PORTAL_SOUND_TYPE = 'glass';

/** What a block does that sounds. */
export type BlockSoundAction =
  | 'place'
  | 'break'
  | 'step'
  | 'hit'
  | 'fall'
  | 'open'
  | 'close'
  | 'press'
  | 'release';

/** The block families that sound when they are used. */
export type UseFamily = 'door' | 'trapdoor' | 'fence_gate' | 'button' | 'lever' | 'container';

/** A use sound the host names (see {@link NameUseSound}). */
export interface UseSoundName {
  readonly family: UseFamily;
  /** The block's id. */
  readonly block: string;
  /**
   * The material the sound follows: a project block's set type (`base`) or wood type, a vanilla
   * block's id path before the family's suffix without weathering or wax (`oak`, `iron`,
   * `copper`); absent for a lever or a container.
   */
  readonly material?: string;
  readonly action: 'open' | 'close' | 'press' | 'release';
}

/** Names the vanilla event of a use sound; `undefined` when it has none. */
export type NameUseSound = (use: UseSoundName) => string | undefined;

/** A sound to play: its event id, volume and pitch. */
export interface ResolvedBlockSound {
  readonly id: string;
  readonly volume: number;
  readonly pitch: number;
  readonly origin?: SimOrigin;
}

/** What the book reads of a target. */
export interface BlockSoundTarget {
  readonly blocks?:
    | { readonly containerSounds?: { readonly open: string; readonly close: string } | undefined }
    | undefined;
}

/** What the book knows of one project block. */
interface ProjectBlockSound {
  readonly soundType: string;
  readonly own?: BlockSoundFacts;
  readonly family?: UseFamily;
  readonly material?: string;
  /** Own set type or container sounds, by action. */
  readonly useSounds: Readonly<Partial<Record<UseSoundName['action'], string>>>;
  readonly origin: SimOrigin;
}

const BLOCK_PATH = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/;

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const TYPE_FAMILIES: Readonly<Record<string, UseFamily>> = {
  door: 'door',
  trapdoor: 'trapdoor',
  fence_gate: 'fence_gate',
  button: 'button',
};

/** The project's blocks as the sounds read them, from the lowered definitions. */
export function projectBlockSounds(files: SimFiles): Map<string, ProjectBlockSound> {
  const out = new Map<string, ProjectBlockSound>();
  for (const path of files.keys()) {
    const match = BLOCK_PATH.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    if (!isRecord(definition)) continue;
    const id = `${match[1]}:${match[2]}`;
    const type = typeof definition.type === 'string' ? definition.type : 'block';
    const own = blockSoundsOf(definition);
    const components = isRecord(definition.components) ? definition.components : {};
    const container = isRecord(components['msm:container']) ? components['msm:container'] : null;
    const family = TYPE_FAMILIES[type] ?? (container !== null ? 'container' : undefined);
    const useSounds: Partial<Record<UseSoundName['action'], string>> = {};
    let material: string | undefined;
    if (family === 'fence_gate') material = nonEmpty(definition.wood_type);
    else if (family !== undefined && family !== 'container') {
      const setType = setTypeOf(definition.set_type);
      material = setType?.base;
      for (const action of ['open', 'close', 'press', 'release'] as const) {
        const sound = setType?.sounds?.[action];
        if (sound !== undefined) useSounds[action] = sound;
      }
    } else if (container !== null) {
      const open = nonEmpty(container.open_sound);
      const close = nonEmpty(container.close_sound);
      if (open !== undefined) useSounds.open = open;
      if (close !== undefined) useSounds.close = close;
    }
    out.set(id, {
      soundType:
        nonEmpty(definition.sound_type) ??
        (type === 'portal' ? PORTAL_SOUND_TYPE : DEFAULT_SOUND_TYPE),
      ...(own === undefined ? {} : { own }),
      ...(family === undefined ? {} : { family }),
      ...(material === undefined ? {} : { material }),
      useSounds,
      origin: { elementId: id },
    });
  }
  return out;
}

/** The vanilla families by id suffix, longest first (`_trapdoor` before `_door`). */
const VANILLA_SUFFIXES: readonly (readonly [string, UseFamily])[] = [
  ['_fence_gate', 'fence_gate'],
  ['_trapdoor', 'trapdoor'],
  ['_door', 'door'],
  ['_button', 'button'],
];

/** The ageing and wax prefixes a vanilla copper block's id carries. */
const AGEING = /^(?:waxed_)?(?:exposed_|weathered_|oxidized_)?/;

/** A vanilla block's family and material by its id, or `undefined`. */
export function vanillaUseFamily(
  id: string,
): { readonly family: UseFamily; readonly material?: string } | undefined {
  if (!id.startsWith('minecraft:')) return undefined;
  const path = id.slice('minecraft:'.length);
  if (path === 'lever') return { family: 'lever' };
  for (const [suffix, family] of VANILLA_SUFFIXES) {
    if (path.endsWith(suffix) && path.length > suffix.length) {
      return { family, material: path.slice(0, -suffix.length).replace(AGEING, '') };
    }
  }
  return undefined;
}

/** The property whose flip sounds a family's use. */
const FLIPS: Readonly<Record<Exclude<UseFamily, 'container'>, string>> = {
  door: 'open',
  trapdoor: 'open',
  fence_gate: 'open',
  button: 'powered',
  lever: 'powered',
};

/** Options of {@link BlockSoundBook}. */
export interface BlockSoundBookOptions {
  readonly files: SimFiles;
  readonly target?: BlockSoundTarget;
  /** The measured facts now (they arrive after the area is made). */
  readonly facts: () => VanillaStateFacts;
  /** Names vanilla use sounds; without it they are silent. */
  readonly nameUse?: NameUseSound;
}

const posOf = (pos: BlockPos) => ({ x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });

/** Block sounds of one area; see the module comment. */
export class BlockSoundBook {
  private files: SimFiles;
  private project: Map<string, ProjectBlockSound>;
  private readonly options: BlockSoundBookOptions;

  constructor(options: BlockSoundBookOptions) {
    this.options = options;
    this.files = options.files;
    this.project = projectBlockSounds(options.files);
  }

  /** New lowered files: the project's blocks are read again. */
  setFiles(files: SimFiles): void {
    if (files === this.files) return;
    this.files = files;
    this.project = projectBlockSounds(files);
  }

  /** The sound type of a state: the measured one, or a project block's. */
  soundType(state: BlockState): SoundTypeFacts | undefined {
    const own = this.project.get(state.name);
    const facts = this.options.facts();
    if (own === undefined) return facts.sounds(state);
    return facts.facts?.soundTypes[own.soundType];
  }

  /** The family a state sounds by when used, with its material. */
  familyOf(
    state: BlockState,
  ): { readonly family: UseFamily; readonly material?: string } | undefined {
    const own = this.project.get(state.name);
    if (own !== undefined) {
      return own.family === undefined
        ? undefined
        : { family: own.family, ...(own.material === undefined ? {} : { material: own.material }) };
    }
    return vanillaUseFamily(state.name);
  }

  /** The sound of a state's action, or `null` when it is silent. */
  resolve(state: BlockState, action: BlockSoundAction): ResolvedBlockSound | null {
    switch (action) {
      case 'open':
      case 'close':
      case 'press':
      case 'release':
        return this.useSound(state, action);
      default:
        return this.typeSound(state, action);
    }
  }

  /** The effect of a state's action at a position, or `null`. */
  effect(state: BlockState, action: BlockSoundAction, pos: BlockPos): SimEffect | null {
    const sound = this.resolve(state, action);
    if (sound === null) return null;
    return {
      kind: 'sound',
      id: sound.id,
      position: posOf(pos),
      volume: sound.volume,
      pitch: sound.pitch,
      ...(sound.origin === undefined ? {} : { origin: sound.origin }),
    };
  }

  /**
   * The sounds of a world event: a placed or broken block's, and a container's opening and
   * closing (doors and the like sound by {@link onChange} instead, so a use is heard once).
   */
  onEvent(event: WorldEvent): SimEffect[] {
    if (event.type !== 'blockSound') return [];
    const { state, action, pos } = event;
    if (action === 'open' || action === 'close') {
      const family = this.familyOf(state)?.family;
      if (family !== undefined && family !== 'container') return [];
      const effect = this.containerEffect(state, action, pos);
      return effect === null ? [] : [effect];
    }
    const effect = this.effect(state, action, pos);
    return effect === null ? [] : [effect];
  }

  /** The sound of a block change: a door, gate, button or lever whose state flipped. */
  onChange(change: {
    readonly pos: BlockPos;
    readonly previous: BlockState | null;
    readonly state: BlockState | null;
  }): SimEffect[] {
    const { previous, state } = change;
    if (previous === null || state === null || previous.name !== state.name) return [];
    const found = this.familyOf(state);
    if (found === undefined || found.family === 'container') return [];
    if (state.properties.half === 'upper') return [];
    const property = FLIPS[found.family];
    const was = previous.properties[property];
    const now = state.properties[property];
    if (was === undefined || now === undefined || was === now) return [];
    const action =
      property === 'open'
        ? now === 'true'
          ? 'open'
          : 'close'
        : now === 'true'
          ? 'press'
          : 'release';
    const effect = this.effect(state, action, change.pos);
    return effect === null ? [] : [effect];
  }

  private typeSound(
    state: BlockState,
    action: 'place' | 'break' | 'step' | 'hit' | 'fall',
  ): ResolvedBlockSound | null {
    const own = this.project.get(state.name);
    const type = this.soundType(state);
    const id = own?.own?.events[action] ?? type?.[action];
    if (id === undefined || id === SILENT_EVENT) return null;
    const volume = own?.own?.volume ?? type?.volume ?? 1;
    const pitch = own?.own?.pitch ?? type?.pitch ?? 1;
    const scale = action === 'step' ? STEP_VOLUME : action === 'fall' ? FALL_VOLUME : 1;
    return {
      id,
      volume: volume * scale,
      pitch: pitch * (action === 'fall' ? FALL_PITCH : 1),
      ...(own === undefined ? {} : { origin: own.origin }),
    };
  }

  private useSound(
    state: BlockState,
    action: 'open' | 'close' | 'press' | 'release',
  ): ResolvedBlockSound | null {
    const own = this.project.get(state.name);
    const found = this.familyOf(state);
    if (found === undefined) return null;
    const id =
      own?.useSounds[action] ??
      this.options.nameUse?.({
        family: found.family,
        block: state.name,
        ...(found.material === undefined ? {} : { material: found.material }),
        action,
      });
    if (id === undefined || id === SILENT_EVENT) return null;
    return { id, volume: 1, pitch: 1, ...(own === undefined ? {} : { origin: own.origin }) };
  }

  private containerEffect(
    state: BlockState,
    action: 'open' | 'close',
    pos: BlockPos,
  ): SimEffect | null {
    const own = this.project.get(state.name);
    let id: string | undefined;
    if (own !== undefined) {
      id = own.useSounds[action] ?? this.options.target?.blocks?.containerSounds?.[action];
    } else {
      id = this.options.nameUse?.({ family: 'container', block: state.name, action });
    }
    if (id === undefined || id === SILENT_EVENT) return null;
    return {
      kind: 'sound',
      id,
      position: posOf(pos),
      volume: 1,
      pitch: 1,
      ...(own === undefined ? {} : { origin: own.origin }),
    };
  }
}
