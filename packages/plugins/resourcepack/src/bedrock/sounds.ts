/**
 * `minecraft:sounds` to Bedrock's sound definitions (ADR 0155 D6, A3; B1304).
 *
 * Each sound event of the project's namespace gives one `sound` entry: `event` is the Java sound
 * event id (`<ns>:<path>`), which the add-on's sounds part turns into Bedrock's event name, and the
 * definition names the project's `.ogg` files by their project path
 * (`assets/<ns>/sounds/<path>.ogg`), which the part copies. Volume, pitch, weight and streaming
 * keep Java's values; one attenuation distance for every file becomes the event's
 * `max_distance`. Minecraft's own sound files have no twin the facts name yet, so they are left
 * out (EL16), as is a file entry naming another sound event, a subtitle and Java's `preload`;
 * an event with no file left is left out. A sounds file of `minecraft` changes Minecraft's own
 * sounds and is left out whole (EL10).
 */
import type {
  BedrockLeftOut,
  BedrockLeftOutReason,
  BedrockLowerContext,
  BedrockLowering,
  BedrockSharedEntry,
  Element,
  Json,
} from '@msm/plugin-api';
import { token } from './pointer';

type JsonObject = { [key: string]: Json };

function rec(value: unknown): JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** The namespace and path of a Java id (a bare path is Minecraft's, as Java reads it). */
function split(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  return colon < 0
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
}

/** The sound events' part of the add-on. */
export function lowerSounds(element: Element, context: BedrockLowerContext): BedrockLowering {
  const ref = { id: element.id, kind: element.kind };
  const { namespace } = split(element.id);
  if (context.facts.identifiers.reserved.includes(namespace)) {
    return {
      files: [],
      entries: [],
      leftOut: [
        {
          element: ref,
          reason: 'minecraft-content',
          words: "Changes to Minecraft's own sounds stay in the Java edition.",
        },
      ],
    };
  }
  const entries: BedrockSharedEntry[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const note = (part: string, reason: BedrockLeftOutReason, words: string, at: string): void => {
    leftOut.push({ element: ref, part, reason, words, at });
  };
  const data = rec(element.data);
  for (const eventPath of Object.keys(data).sort()) {
    const event = `${namespace}:${eventPath}`;
    // The event's place in the element's data (ADR 0160 D6), and its files' list.
    const at = `/${token(eventPath)}`;
    const body = rec(data[eventPath]);
    const list = Array.isArray(body.sounds) ? body.sounds : [];
    const sounds: JsonObject[] = [];
    const distances: number[] = [];
    const minecraft: string[] = [];
    let firstMinecraft = '';
    let preload: string | undefined;
    for (const [index, item] of list.entries()) {
      const entry = typeof item === 'string' ? { name: item } : rec(item);
      const name = typeof entry.name === 'string' ? entry.name : '';
      if (name === '') continue;
      if (entry.type === 'event') {
        note(
          `the sound ${event}'s entry ${name}`,
          'no-component',
          'Bedrock sound definitions name sound files, not other sound events.',
          `${at}/sounds/${index}`,
        );
        continue;
      }
      const file = split(name);
      if (context.facts.identifiers.reserved.includes(file.namespace)) {
        if (minecraft.length === 0) firstMinecraft = `${at}/sounds/${index}`;
        minecraft.push(name);
        continue;
      }
      const out: JsonObject = { name: `assets/${file.namespace}/sounds/${file.path}.ogg` };
      for (const field of ['volume', 'pitch', 'weight'] as const) {
        const value = num(entry[field]);
        if (value !== undefined) out[field] = value;
      }
      if (entry.stream === true) out.stream = true;
      if (entry.preload === true) preload ??= `${at}/sounds/${index}`;
      distances.push(num(entry.attenuation_distance) ?? 16);
      sounds.push(out);
    }
    if (minecraft.length > 0) {
      note(
        minecraft.length === 1
          ? `the sound ${event}'s file ${minecraft[0]}`
          : `the sound ${event}'s ${minecraft.length} files of Minecraft's`,
        'not-checked',
        "MSM has not checked Bedrock's own sound files yet, so Minecraft's are left out.",
        firstMinecraft,
      );
    }
    if (sounds.length === 0) {
      note(`the sound ${event}`, 'missing-name', 'None of its sound files goes to Bedrock.', at);
      continue;
    }
    const definition: JsonObject = { sounds };
    const first = distances[0] ?? 16;
    if (first !== 16) definition.max_distance = first;
    if (distances.some((distance) => distance !== first)) {
      note(
        `the sound ${event}'s distances`,
        'no-component',
        'Bedrock gives a sound event one distance, so its files are heard as far as the first.',
        `${at}/sounds`,
      );
    }
    if (typeof body.subtitle === 'string') {
      note(
        `the sound ${event}'s subtitle`,
        'no-component',
        'Bedrock sound events have no subtitle.',
        `${at}/subtitle`,
      );
    }
    if (preload !== undefined) {
      note(
        `the sound ${event}'s preloading`,
        'no-component',
        'Bedrock sound definitions have no preload setting.',
        preload,
      );
    }
    entries.push({ kind: 'sound', event, definition });
  }
  if (entries.length === 0 && leftOut.length > 0) {
    const first = leftOut.find((line) => line.reason === 'not-checked') ?? leftOut[0];
    return {
      files: [],
      entries: [],
      leftOut: [
        {
          element: ref,
          reason: first?.reason ?? 'missing-name',
          words:
            first?.reason === 'not-checked'
              ? "Its sound events play only Minecraft's own sound files, whose Bedrock twins MSM has not checked yet."
              : 'None of its sound events goes to Bedrock.',
        },
      ],
    };
  }
  return { files: [], entries, leftOut };
}
