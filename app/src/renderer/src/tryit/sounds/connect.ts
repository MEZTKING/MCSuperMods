/**
 * Minecraft's sounds in one Try it area (ADR 0147 D8 as amended by A2; B1164). The side panel's
 * **Sounds** switch (`panels/SoundsPanel.tsx`) connects an area once it is shown:
 *
 * - the area's effects get the reader of the user's own asset store, so Minecraft's sound
 *   events play (`effects.ts`; without the Minecraft folder they stay captions);
 * - placing and breaking a block, and a container's screen opening and closing, sound by the
 *   source's `blockSound` events; a door, trapdoor, gate, button or lever by its state flipping
 *   in the world, whoever flips it (`@msm/sim` `BlockSoundBook`);
 * - footsteps and landings by the source's step seam (`StepSounds`), over the same book;
 * - a project mob's own ambient sound now and then (`MobSounds`).
 *
 * Sounds are heard flat, without distance or echo (ADR 0121 D2), said once in What happened.
 * Everything here is read from the area as it is now (its files, target and measured facts), so
 * a live edit or the facts arriving later are heard at the next sound.
 */
import {
  BlockSoundBook,
  type BlockSoundTarget,
  MobSounds,
  type SimEffect,
  type WorldEvent,
} from '@msm/sim';
import type { VanillaSoundReader } from '../../audio/vanilla-sounds';
import type { TryItArea } from '../session-source';
import { vanillaUseSoundNamer } from './names';

/** The line What happened shows once: what the sounds do not do. */
export const SOUNDS_FLAT_LINE =
  'sounds fading with distance and echoing (here they are heard flat), and footsteps timed exactly (here about right)';

/** The sounds of one area; {@link TryItSounds.dispose} stops them. */
export class TryItSounds {
  readonly book: BlockSoundBook;
  readonly mobs: MobSounds;
  private readonly area: TryItArea;
  private events: ReadonlySet<string> | null = null;
  private readonly stops: (() => void)[] = [];
  private disposed = false;

  constructor(area: TryItArea, reader: VanillaSoundReader | null) {
    this.area = area;
    const target: BlockSoundTarget = {
      get blocks() {
        return area.target.blocks;
      },
    };
    this.book = new BlockSoundBook({
      files: area.files,
      target,
      facts: () => area.source.stateFacts,
      nameUse: vanillaUseSoundNamer(() => this.events),
    });
    this.mobs = new MobSounds({ files: area.files });
    area.effects.setVanillaSounds(reader);
    if (reader !== null) {
      void reader.soundsJson().then((json) => {
        if (this.disposed || json === null || typeof json !== 'object' || Array.isArray(json)) {
          return;
        }
        this.events = new Set(Object.keys(json));
      });
    }
    area.source.steps.setResolver((state, action) => {
      this.book.setFiles(area.files);
      return this.book.resolve(state, action);
    });
    this.stops.push(
      area.source.world.onChange((change) => {
        // Filling a ground changes every cell; nothing there is a use.
        if (change.previous === null || change.state === null) return;
        this.play(this.book.onChange(change));
      }),
      area.source.subscribe((event) => this.onEvent(event)),
    );
    area.source.log.onlyInMinecraft(SOUNDS_FLAT_LINE);
  }

  /** Stops hearing the area and hands its effects back as they were. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const stop of this.stops.splice(0)) stop();
    this.area.source.steps.setResolver(undefined);
    this.area.effects.setVanillaSounds(null);
  }

  private onEvent(event: WorldEvent): void {
    if (event.type === 'blockSound') {
      this.book.setFiles(this.area.files);
      this.play(this.book.onEvent(event));
      return;
    }
    if (event.type === 'entities') {
      this.mobs.setFiles(this.area.files);
      this.play(this.mobs.tick(event.entities));
    }
  }

  private play(effects: readonly SimEffect[]): void {
    for (const effect of effects) this.area.effects.sound(effect);
  }
}

/** Connects an area's sounds (see the module comment); returns what disconnects them. */
export function connectTryItSounds(area: TryItArea, reader: VanillaSoundReader | null): () => void {
  const sounds = new TryItSounds(area, reader);
  return () => sounds.dispose();
}
