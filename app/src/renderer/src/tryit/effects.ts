/**
 * Sounds, chips and portal hums in Try it (ADR 0085 D6, L13; B398).
 *
 * - **Sounds.** A sound the simulation asks for is shown as a caption, the way the game's
 *   subtitles show one. A project sound (an event key of the project's `sounds.json`) also plays:
 *   its first `.ogg` file is read from the lowered files or the project's assets and played
 *   through the Web Audio API ({@link webAudioOut}; the page's Content Security Policy allows no
 *   `data:` media, and decoding bytes needs none); its volume falls off with distance as the
 *   game's does, over 16 blocks times the volume.
 * - **Minecraft's sounds** (ADR 0147 D8, B1164). Once the view hands in a reader of the user's
 *   own asset store ({@link TryItEffects.setVanillaSounds}, `audio/vanilla-sounds.ts`), a
 *   Minecraft sound event is resolved through vanilla's `sounds.json` (`audio/resolve.ts`), one
 *   file picked by weight, read from the store when it plays and played flat (ADR 0121 D2: no
 *   distance fall-off, only silence beyond the sound's range). Nothing is kept, written or
 *   bundled (ADR 0011). `minecraft:intentionally_empty` and an event this version does not have
 *   are silent. Without the Minecraft folder it stays a caption that says so; without a reader at
 *   all (before B1164's panel connects) the caption says it plays only in the game (L13).
 * - **At most {@link MAX_SOUNDS_PER_TICK} sounds play in one tick**; the rest are captions only.
 *   **Sounds** off ({@link TryItEffects.setMuted}) keeps the captions and plays nothing.
 * - **Chips** (D6) are short words about the player or a mob ("Glowing for 3 seconds"). Each
 *   stays as long as its words say, else {@link CHIP_TICKS} ticks.
 * - **Portal hums.** A portal block near the player plays its ambient sound about once in
 *   {@link PORTAL_HUM_ONE_IN} ticks (the runtime's `MsmPortalBlock.animateTick`); like the ambient
 *   particles, every portal block within range gets the chance each tick.
 *
 * Time is counted in simulation ticks, so a paused clock keeps chips and captions on screen. No
 * React and no GL: the view reads {@link TryItEffects.chips} and {@link TryItEffects.captions}.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import {
  type BlockPos,
  type BlockState,
  readJsonFile,
  type SimEffect,
  type SimFiles,
  type SimOrigin,
  soundName,
  type Vec3,
} from '@msm/sim';
import { type SoundOut, webAudioOut } from '../audio/player';
import { pickEntry, resolveSoundEvent, splitSoundId } from '../audio/resolve';
import { type VanillaSoundReader, vanillaSoundKey } from '../audio/vanilla-sounds';
import { AMBIENT_RANGE, type Random, seededRandom } from './ambient';

export { type SoundOut, webAudioOut };

/** How long a chip without a time in its words stays, in ticks. */
export const CHIP_TICKS = 60;
/** The longest a chip stays, in ticks. */
export const CHIP_TICKS_MAX = 600;
/** How long a caption stays after its sound, in ticks. */
export const CAPTION_TICKS = 50;
/** The most chips and captions shown at once; the oldest go first. */
export const MAX_SHOWN = 6;
/** A portal plays its ambient sound about once in this many ticks (ADR 0077 D4). */
export const PORTAL_HUM_ONE_IN = 100;
/** How far a sound of volume 1 carries, in blocks (the game's linear fall-off). */
export const SOUND_RANGE = 16;

/** The words under the sounds list for Minecraft's own sounds (ADR 0085 L13). */
export const VANILLA_SOUND_NOTE = 'Minecraft sound: it plays only in the game.';
/** Why a Minecraft sound is a caption only: the Minecraft folder is not set up (B1164). */
export const NO_FOLDER_SOUND_NOTE = 'set up the Minecraft folder to hear it';
/** Why a sound is a caption only: the **Sounds** switch is off (B1164). */
export const SOUNDS_OFF_NOTE = 'sounds are off';
/** The most sounds played in one tick (ADR 0147 D8); the rest are captions only. */
export const MAX_SOUNDS_PER_TICK = 8;
/** The event the game leaves silent on purpose. */
export const SILENT_SOUND = 'minecraft:intentionally_empty';

/** What a Minecraft block or mob sound says, in plain words: `Stone: placed`. */
const ACTION_WORDS: Readonly<Record<string, string>> = {
  place: 'placed',
  break: 'broken',
  step: 'footsteps',
  fall: 'landing',
  hit: 'hit',
  open: 'opens',
  close: 'closes',
  click: 'clicks',
  click_on: 'clicks on',
  click_off: 'clicks off',
  ambient: 'calls',
  hurt: 'hurt',
  death: 'dies',
};

/** A Minecraft sound event in plain words (`minecraft:block.stone.place` is `Stone: placed`). */
export function vanillaCaption(id: string): string {
  const path = id.slice(id.indexOf(':') + 1).split('.');
  if (path.length < 3) return soundName(id);
  const action = path.at(-1) as string;
  const what = path.slice(1, -1).join(' ').replaceAll('_', ' ');
  const words = ACTION_WORDS[action] ?? action.replaceAll('_', ' ');
  return `${what.charAt(0).toUpperCase()}${what.slice(1)}: ${words}`;
}

/** How long a chip stays: the seconds its words name, else {@link CHIP_TICKS}. */
export function chipTicks(text: string): number {
  const match = /for (\d+(?:\.\d+)?) seconds?/.exec(text);
  if (match === null) return CHIP_TICKS;
  return Math.min(CHIP_TICKS_MAX, Math.max(1, Math.round(Number(match[1]) * 20)));
}

/** A chip on screen. */
export interface ShownChip {
  readonly serial: number;
  readonly text: string;
  /** `player`, or the mob's entity id. */
  readonly target: 'player' | number;
  /** The tick it goes. */
  readonly until: number;
  readonly origin?: SimOrigin;
}

/** A caption on screen. */
export interface ShownCaption {
  /** The sound event id (one caption per sound; a repeat keeps it on screen longer). */
  readonly id: string;
  /** The sound in plain words. */
  readonly text: string;
  /** True for a project sound the view plays; false for a caption only. */
  readonly played: boolean;
  /** Why it was not played, for a caption only. */
  readonly note?: string;
  readonly until: number;
  readonly origin?: SimOrigin;
}

/** Reads a project asset (`assets/<namespace>/<path>`) the lowered files do not hold. */
export type ReadProjectAsset = (namespace: string, path: string) => Promise<Uint8Array | null>;

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A namespace's `sounds.json` with every bare name made the namespace's own (`hum` in `demo`'s
 * file is `demo:hum`): Try it has always read a bare name as the event's namespace, where the
 * shared resolver reads it as Minecraft's, as the game does. Kept so Try it plays what it did.
 */
function ownNames(soundsJson: JsonObject, namespace: string): JsonObject {
  const own = (name: string): string => (name.includes(':') ? name : `${namespace}:${name}`);
  const out: JsonObject = {};
  for (const [path, registration] of Object.entries(soundsJson)) {
    if (!isRecord(registration) || !Array.isArray(registration.sounds)) {
      out[path] = registration;
      continue;
    }
    out[path] = {
      ...registration,
      sounds: registration.sounds.map((one): Json => {
        if (typeof one === 'string') return one === '' ? one : own(one);
        if (isRecord(one) && typeof one.name === 'string' && one.name !== '') {
          return { ...one, name: own(one.name) };
        }
        return one;
      }),
    };
  }
  return out;
}

/**
 * The `.ogg` file of a project sound event: the first file of its entries as the shared resolver
 * (`audio/resolve.ts`) lists them; an event entry (`"type": "event"`) is followed, at most three
 * deep. `null` when the definitions do not name one. Minecraft's own `sounds.json` is never read
 * here (Try it plays only the project's sounds, L13).
 */
export function soundFileOf(
  soundsJson: Json | undefined,
  id: string,
  read: (namespace: string) => Json | undefined = () => undefined,
  depth = 0,
): { namespace: string; path: string } | null {
  const { namespace, path } = splitSoundId(id);
  if (!isRecord(soundsJson)) return null;
  const resolved = resolveSoundEvent(
    `${namespace}:${path}`,
    { [namespace]: ownNames(soundsJson, namespace) },
    null,
  );
  for (const entry of resolved.entries) {
    if (entry.type === 'event') {
      if (depth > 2) continue;
      const next = splitSoundId(entry.name);
      const found = soundFileOf(
        read(next.namespace),
        `${next.namespace}:${next.path}`,
        read,
        depth + 1,
      );
      if (found !== null) return found;
      continue;
    }
    const file = splitSoundId(entry.name);
    return { namespace: file.namespace, path: `sounds/${file.path}.ogg` };
  }
  return null;
}

/** Options of {@link TryItEffects}. */
export interface TryItEffectsOptions {
  files: SimFiles;
  /** The current tick. */
  now: () => number;
  /** Where the player listens from (the eye). */
  listener: () => Vec3;
  /** Reads project assets the lowered files do not hold (sound files, `sounds.json`). */
  readProjectAsset?: ReadProjectAsset;
  /** Plays project sounds; `null` shows captions only. */
  audio?: SoundOut | null;
  /** Picks a Minecraft sound's file by weight; seeded by default. */
  random?: () => number;
  /**
   * Told when a caption comes after the tick that asked for it (a Minecraft sound waits on the
   * reads of `sounds.json`), so a paused clock still shows it; the test area's own `changed`.
   */
  onLateChange?: () => void;
}

/** The chips and captions of one test area; see the module comment. */
export class TryItEffects {
  private files: SimFiles;
  private readonly options: TryItEffectsOptions;
  private chipList: ShownChip[] = [];
  private captionList: ShownCaption[] = [];
  private serial = 0;
  private revisionCount = 0;
  /** `sounds.json` read from the project's assets, by namespace (when the files lack it). */
  private readonly soundsRead = new Map<string, Json | null>();
  private readonly soundsPending = new Map<string, Promise<Json | null>>();
  /** Reads Minecraft's sounds from the user's asset store (B1164); `null` until handed in. */
  private vanilla: VanillaSoundReader | null = null;
  private muted = false;
  private readonly random: () => number;
  /** The tick the sounds were counted in, and how many played in it. */
  private playedTick = Number.NaN;
  private playedCount = 0;

  constructor(options: TryItEffectsOptions) {
    this.options = options;
    this.files = options.files;
    this.random = options.random ?? seededRandom(0x50d5);
  }

  /** Hands in the reader of Minecraft's own sounds (B1164), or takes it away with `null`. */
  setVanillaSounds(reader: VanillaSoundReader | null): void {
    this.vanilla = reader;
  }

  /** The **Sounds** switch: off keeps the captions and plays nothing. */
  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Whether the **Sounds** switch is off. */
  get isMuted(): boolean {
    return this.muted;
  }

  /** Takes one of this tick's {@link MAX_SOUNDS_PER_TICK} sounds; false when they are used up. */
  private takeSlot(): boolean {
    const now = this.options.now();
    if (now !== this.playedTick) {
      this.playedTick = now;
      this.playedCount = 0;
    }
    if (this.playedCount >= MAX_SOUNDS_PER_TICK) return false;
    this.playedCount += 1;
    return true;
  }

  /** New lowered files: project sounds are looked up again. */
  setFiles(files: SimFiles): void {
    if (files === this.files) return;
    this.files = files;
    this.soundsRead.clear();
    this.soundsPending.clear();
  }

  /** The chips on screen, oldest first. */
  get chips(): readonly ShownChip[] {
    return this.chipList;
  }

  /** The captions on screen, oldest first. */
  get captions(): readonly ShownCaption[] {
    return this.captionList;
  }

  /** Grows with every chip or caption that comes or goes. */
  get revision(): number {
    return this.revisionCount;
  }

  /** A `chip` effect. */
  chip(effect: SimEffect): void {
    const target = effect.target ?? 'player';
    this.serial += 1;
    // The same words about the same one replace the older chip.
    this.chipList = this.chipList.filter(
      (chip) => !(chip.text === effect.id && chip.target === target),
    );
    this.chipList.push({
      serial: this.serial,
      text: effect.id,
      target,
      until: this.options.now() + chipTicks(effect.id),
      ...(effect.origin === undefined ? {} : { origin: effect.origin }),
    });
    if (this.chipList.length > MAX_SHOWN) this.chipList.splice(0, this.chipList.length - MAX_SHOWN);
    this.revisionCount += 1;
  }

  /** A `sound` effect: a caption, and the sound itself when it can be played. */
  sound(effect: SimEffect): void {
    const id = effect.id.includes(':') ? effect.id : `minecraft:${effect.id}`;
    if (id === SILENT_SOUND) return;
    const { namespace } = splitSoundId(id);
    if (namespace === 'minecraft') {
      if (this.vanilla === null) {
        this.caption(id, false, VANILLA_SOUND_NOTE, effect.origin);
        return;
      }
      this.vanillaSound(this.vanilla, id, effect);
      return;
    }
    const volume = this.volumeAt(effect);
    const known = this.soundsJson(namespace);
    if (known instanceof Promise) {
      // The first sound of a namespace waits for its `sounds.json`.
      void known.then(() => this.playProjectSound(id, volume, effect));
      return;
    }
    this.playProjectSound(id, volume, effect);
  }

  /** Takes the chips and captions whose time is up. */
  tick(): void {
    const now = this.options.now();
    const chips = this.chipList.filter((chip) => chip.until > now);
    const captions = this.captionList.filter((caption) => caption.until > now);
    if (chips.length !== this.chipList.length || captions.length !== this.captionList.length) {
      this.chipList = chips;
      this.captionList = captions;
      this.revisionCount += 1;
    }
  }

  /** No chips and no captions ("Clear the area"). */
  clear(): void {
    this.chipList = [];
    this.captionList = [];
    this.revisionCount += 1;
  }

  private volumeAt(effect: SimEffect): number {
    const volume = effect.volume ?? 1;
    if (effect.position === undefined) return Math.min(1, volume);
    const ear = this.options.listener();
    const distance = Math.hypot(
      effect.position.x - ear.x,
      effect.position.y - ear.y,
      effect.position.z - ear.z,
    );
    const range = SOUND_RANGE * Math.max(1, volume);
    return Math.min(1, volume) * Math.max(0, 1 - distance / range);
  }

  private soundsJson(namespace: string): Json | undefined | Promise<Json | null> {
    const lowered = readJsonFile(this.files, `assets/${namespace}/sounds.json`);
    if (lowered !== undefined) return lowered;
    if (this.soundsRead.has(namespace)) return this.soundsRead.get(namespace) ?? undefined;
    const read = this.options.readProjectAsset;
    if (read === undefined) return undefined;
    let pending = this.soundsPending.get(namespace);
    if (pending === undefined) {
      pending = read(namespace, 'sounds.json').then(
        (bytes) => {
          let parsed: Json | null = null;
          if (bytes !== null) {
            try {
              parsed = JSON.parse(new TextDecoder().decode(bytes)) as Json;
            } catch {
              parsed = null;
            }
          }
          this.soundsRead.set(namespace, parsed);
          return parsed;
        },
        () => {
          this.soundsRead.set(namespace, null);
          return null;
        },
      );
      this.soundsPending.set(namespace, pending);
    }
    return pending;
  }

  private playProjectSound(id: string, volume: number, effect: SimEffect): void {
    const read = (namespace: string): Json | undefined => {
      const found = this.soundsJson(namespace);
      return found instanceof Promise ? undefined : found;
    };
    const file = soundFileOf(read(splitSoundId(id).namespace), id, read);
    if (file === null) {
      this.caption(id, false, 'This sound is not in the project.', effect.origin);
      return;
    }
    this.caption(id, !this.muted, this.muted ? SOUNDS_OFF_NOTE : undefined, effect.origin);
    const audio = this.options.audio;
    if (audio === null || audio === undefined || volume <= 0 || this.muted) return;
    if (!this.takeSlot()) return;
    const key = `${file.namespace}/${file.path}`;
    const lowered = this.files.get(`assets/${key}`);
    if (lowered instanceof Uint8Array) {
      audio.play(key, lowered, volume, effect.pitch ?? 1);
      return;
    }
    void this.options
      .readProjectAsset?.(file.namespace, file.path)
      .then((bytes) => {
        if (bytes !== null && bytes.length > 0) audio.play(key, bytes, volume, effect.pitch ?? 1);
      })
      .catch(() => {});
  }

  /**
   * A Minecraft sound with the reader handed in: silent beyond its range, a caption, and the
   * sound itself through vanilla's `sounds.json` when the folder is set up, the switch is on and
   * this tick has a slot left (decided now, before the reads, so the limit is the tick's own).
   */
  private vanillaSound(reader: VanillaSoundReader, id: string, effect: SimEffect): void {
    const volume = effect.volume ?? 1;
    if (!this.audible(effect)) return;
    const audio = this.options.audio;
    const play =
      !this.muted && audio !== null && audio !== undefined && volume > 0 && this.takeSlot();
    void reader
      .soundsJson()
      .then(async (json) => {
        if (json === null) {
          this.caption(id, false, NO_FOLDER_SOUND_NOTE, effect.origin);
          this.options.onLateChange?.();
          return;
        }
        const resolved = resolveSoundEvent(id, {}, json);
        // An event this version does not have is silent (A2).
        if (resolved.entries.length === 0) return;
        this.caption(id, !this.muted, this.muted ? SOUNDS_OFF_NOTE : undefined, effect.origin);
        this.options.onLateChange?.();
        if (!play || audio === null || audio === undefined) return;
        const picked = pickEntry(resolved, this.random);
        const key = picked === null ? null : vanillaSoundKey(picked.entry.name);
        if (picked === null || key === null) return;
        const bytes = await reader.file(key);
        if (bytes === null || bytes.length === 0) return;
        audio.play(
          key,
          bytes,
          Math.min(1, Math.max(0, volume * picked.entry.volume)),
          (effect.pitch ?? 1) * picked.entry.pitch,
        );
      })
      .catch(() => {});
  }

  /** Whether a sound reaches the player: within 16 blocks times its volume, or placeless. */
  private audible(effect: SimEffect): boolean {
    if (effect.position === undefined) return true;
    const ear = this.options.listener();
    const distance = Math.hypot(
      effect.position.x - ear.x,
      effect.position.y - ear.y,
      effect.position.z - ear.z,
    );
    return distance <= SOUND_RANGE * Math.max(1, effect.volume ?? 1);
  }

  private caption(id: string, played: boolean, note?: string, origin?: SimOrigin): void {
    const until = this.options.now() + CAPTION_TICKS;
    this.captionList = this.captionList.filter((caption) => caption.id !== id);
    const minecraft = splitSoundId(id).namespace === 'minecraft';
    this.captionList.push({
      id,
      text: minecraft && this.vanilla !== null ? vanillaCaption(id) : soundName(id),
      played,
      until,
      ...(note === undefined ? {} : { note }),
      ...(origin === undefined ? {} : { origin }),
    });
    if (this.captionList.length > MAX_SHOWN) {
      this.captionList.splice(0, this.captionList.length - MAX_SHOWN);
    }
    this.revisionCount += 1;
  }
}

/** The world the portal hums read; `SimWorld` fits. */
export interface HumWorld {
  get(pos: BlockPos): BlockState | null;
  blocks(): Iterable<{ readonly pos: BlockPos; readonly state: BlockState }>;
  onChange?(listener: (change: { readonly pos: BlockPos }) => void): () => void;
}

const BLOCK_PATH = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/;

/**
 * The ambient sound of each project portal block (ADR 0077): `sounds.ambient`, `false` for none,
 * else the target's portal sound.
 */
export function portalHumsFromFiles(
  files: SimFiles,
  defaultSound: string | undefined,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const path of files.keys()) {
    const match = BLOCK_PATH.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    if (!isRecord(definition) || definition.type !== 'portal') continue;
    const sounds = isRecord(definition.sounds) ? definition.sounds : {};
    const ambient = sounds.ambient;
    if (ambient === false) continue;
    const sound = typeof ambient === 'string' && ambient !== '' ? ambient : defaultSound;
    if (sound !== undefined) out.set(`${match[1]}:${match[2]}`, sound);
  }
  return out;
}

const posKey = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;

/** Portal hums of the test area; see the module comment. */
export class PortalHums {
  private hums: Map<string, string>;
  private readonly defaultSound: string | undefined;
  private readonly random: Random;
  private world: HumWorld | null = null;
  private unsubscribe: (() => void) | null = null;
  private index: Map<string, BlockPos> | null = null;

  constructor(options: { files: SimFiles; defaultSound?: string; seed?: number; random?: Random }) {
    this.defaultSound = options.defaultSound;
    this.hums = portalHumsFromFiles(options.files, this.defaultSound);
    this.random = options.random ?? seededRandom((options.seed ?? 1) ^ 0x51ed);
  }

  /** New lowered files. */
  setFiles(files: SimFiles): void {
    this.hums = portalHumsFromFiles(files, this.defaultSound);
    this.index = null;
  }

  /** One tick: each portal block within range hums about once in {@link PORTAL_HUM_ONE_IN}. */
  tick(world: HumWorld, player: Vec3, play: (effect: SimEffect) => void): void {
    if (this.world !== world) {
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.world = world;
      this.index = null;
      if (world.onChange !== undefined) {
        this.unsubscribe = world.onChange(({ pos }) => {
          if (this.index === null) return;
          const state = world.get(pos);
          if (state !== null && this.hums.has(state.name)) this.index.set(posKey(pos), pos);
          else this.index.delete(posKey(pos));
        });
      }
    }
    if (this.hums.size === 0) return;
    if (this.index === null) {
      const index = new Map<string, BlockPos>();
      for (const { pos, state } of world.blocks()) {
        if (this.hums.has(state.name)) index.set(posKey(pos), { x: pos.x, y: pos.y, z: pos.z });
      }
      this.index = index;
    }
    const range2 = AMBIENT_RANGE * AMBIENT_RANGE;
    for (const pos of this.index.values()) {
      const dx = pos.x + 0.5 - player.x;
      const dy = pos.y + 0.5 - player.y;
      const dz = pos.z + 0.5 - player.z;
      if (dx * dx + dy * dy + dz * dz > range2) continue;
      if (Math.floor(this.random() * PORTAL_HUM_ONE_IN) !== 0) continue;
      const state = world.get(pos);
      const sound = state === null ? undefined : this.hums.get(state.name);
      if (sound === undefined || state === null) continue;
      play({
        kind: 'sound',
        id: sound,
        position: { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 },
        volume: 0.5,
        pitch: 0.8 + this.random() * 0.4,
        origin: { elementId: state.name, pointer: '/sounds/ambient' },
      });
    }
  }

  /** Stops following the world. */
  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.world = null;
    this.index = null;
  }
}
