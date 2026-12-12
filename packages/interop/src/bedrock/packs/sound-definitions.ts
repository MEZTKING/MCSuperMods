/**
 * A Bedrock resource pack's `sounds/sound_definitions.json` read (ADR 0151 R4): each sound event
 * with its category, distances and sound files, in the form the add-on writes (ADR 0155 A3:
 * `sound_definitions` with `category`, `min_distance`, `max_distance` and `sounds` of names or
 * objects with `name`, `volume`, `pitch`, `stream`, `load_on_low_memory`) and in the older form
 * without the `sound_definitions` wrapper. A sound file is named by its path without its ending,
 * as Bedrock names it. Pure.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One sound file of an event. */
export interface BedrockSoundFile {
  /** Its path in the pack without its ending. */
  name: string;
  volume: number | null;
  pitch: number | null;
  /** Played as it loads (a long sound). */
  stream: boolean;
}

/** One sound event. */
export interface BedrockSoundEvent {
  /** Its name as Bedrock plays it (`mob.pig.say`). */
  name: string;
  category: string | null;
  minDistance: number | null;
  maxDistance: number | null;
  sounds: BedrockSoundFile[];
}

/** What {@link readBedrockSoundDefinitions} found. */
export interface BedrockSoundDefinitions {
  /** The events, sorted by name. */
  events: BedrockSoundEvent[];
  /** The file's `format_version`, when written. */
  formatVersion: string | null;
}

const WRAPPER = 'sound_definitions';
const VERSION = 'format_version';

function numberOf(value: Json | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Reads `sound_definitions.json` (already parsed). */
export function readBedrockSoundDefinitions(json: Json): BedrockSoundDefinitions {
  if (!isObject(json)) return { events: [], formatVersion: null };
  const version = json[VERSION];
  const body = isObject(json[WRAPPER]) ? json[WRAPPER] : json;
  const events: BedrockSoundEvent[] = [];
  for (const name of Object.keys(body).sort()) {
    if (body === json && (name === VERSION || name === WRAPPER)) continue;
    const value = body[name];
    if (!isObject(value)) continue;
    const sounds: BedrockSoundFile[] = [];
    for (const item of Array.isArray(value.sounds) ? value.sounds : []) {
      if (typeof item === 'string' && item !== '') {
        sounds.push({ name: item, volume: null, pitch: null, stream: false });
      } else if (isObject(item) && typeof item.name === 'string' && item.name !== '') {
        sounds.push({
          name: item.name,
          volume: numberOf(item.volume),
          pitch: numberOf(item.pitch),
          stream: item.stream === true,
        });
      }
    }
    events.push({
      name,
      category: typeof value.category === 'string' ? value.category : null,
      minDistance: numberOf(value.min_distance),
      maxDistance: numberOf(value.max_distance),
      sounds,
    });
  }
  return { events, formatVersion: typeof version === 'string' ? version : null };
}
