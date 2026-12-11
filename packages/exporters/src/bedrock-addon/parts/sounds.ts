/**
 * Sounds: `sound_definitions.json`, `sounds.json` and the sound files (ADR 0155 D6, A3, EL16;
 * B1304).
 *
 * - **Event names.** A `sound` entry carries the Java sound event id (`<ns>:<path>`), which is
 *   what the resolver answers a `sound` reference with and what a mob's `entity_sound` names.
 *   Bedrock's sound events are not namespaced (Mojang's tracker, MCPE-137614, in ADR 0155's
 *   context; the schemas package gives no pattern), so the part writes each as
 *   {@link bedrockSoundEvent}: the `:` and every `/` become `.` (`ruby_mod:golem/hum` is played as
 *   `ruby_mod.golem.hum`). Two events that meet on one name are both left out.
 * - **Files.** A definition names project files by path (`assets/<ns>/sounds/<path>.ogg`); each
 *   is copied to `sounds/<ns>/<path>.ogg` and named without its ending, as Bedrock names sound
 *   files. A file the project lacks, or of a form Bedrock does not play, is left out by name; an
 *   event left with no file is left out.
 * - **Categories.** Java's sound events have none (the code that plays one picks its source), so
 *   an event a mob plays takes the category of Java's source for that mob (`hostile` for a
 *   monster, else `neutral`) through the facts' `fromJava`; a source the facts do not pair goes
 *   without one, named (B1330). Other events go without one, as on Java.
 * - **`sounds.json`.** Each mob's sound hooks under the facts' entity section, the hook to the
 *   Bedrock event; a hook whose event does not go is named on the mob. Block sound groups go in
 *   `blocks.json` (the assembler's), Bedrock's own groups only (EL16).
 *
 * Owner: B1304.
 */

import type { BedrockLeftOut, BedrockLeftOutReason, Json } from '@msm/plugin-api';
import { comparePaths } from '../../zip';
import type {
  BedrockAddonInput,
  BedrockElementRef,
  BedrockPartContext,
  BedrockPartFile,
  BedrockPartResult,
} from '../index';
import { jsonBytes } from '../lists';

type JsonObject = { [key: string]: Json };

const keyOf = (ref: BedrockElementRef): string => `${ref.kind}|${ref.id}`;

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rec(value: unknown): JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

/**
 * Bedrock's name of a Java sound event: the namespace, then the path, joined and split by `.`
 * (`ruby_mod:block.ruby/chime` to `ruby_mod.block.ruby.chime`). @experimental
 */
export function bedrockSoundEvent(javaId: string): string {
  const colon = javaId.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : javaId.slice(0, colon);
  const path = colon < 0 ? javaId : javaId.slice(colon + 1);
  return `${namespace}.${path.replace(/\//g, '.')}`;
}

/** The Java source a mob's sounds play in: `hostile` for a monster, else `neutral`. */
function mobSource(input: BedrockAddonInput, entity: string): string {
  for (const item of input.elements) {
    for (const file of item.lowering?.files ?? []) {
      if (file.pack !== 'behaviour' || !('json' in file.contents)) continue;
      const body = rec(rec(file.contents.json)['minecraft:entity']);
      if (rec(body.description).identifier !== entity) continue;
      const components = rec(body.components);
      const families = Object.values(components)
        .map((component) => rec(component).family)
        .find((family) => Array.isArray(family));
      return Array.isArray(families) && families.includes('monster') ? 'hostile' : 'neutral';
    }
  }
  return 'neutral';
}

/** Sounds: the definitions, the mobs' hooks and the sound files of what goes. */
export function buildSounds(
  input: BedrockAddonInput,
  context: BedrockPartContext,
): BedrockPartResult {
  const { facts } = input;
  const folders = facts.paths.resources;
  const build = context.mode === 'build';
  const assets = new Map(input.assets.map((asset) => [asset.path, asset.bytes]));
  const files: BedrockPartFile[] = [];
  const leftOut: BedrockLeftOut[] = [];
  const note = (
    element: BedrockElementRef,
    part: string,
    reason: BedrockLeftOutReason,
    words: string,
  ): void => {
    leftOut.push({ element, part, reason, words });
  };

  const events: { element: BedrockElementRef; event: string; definition: Json }[] = [];
  const hooks: { element: BedrockElementRef; entity: string; event: string; sound: string }[] = [];
  for (const { element, entry } of context.entries) {
    if (entry.kind === 'sound')
      events.push({ element, event: entry.event, definition: entry.definition });
    else if (entry.kind === 'entity_sound') {
      hooks.push({ element, entity: entry.entity, event: entry.event, sound: entry.sound });
    }
  }

  // Bedrock names, and the events that meet on one.
  const byName = new Map<string, string[]>();
  for (const { event } of events) {
    const name = bedrockSoundEvent(event);
    const list = byName.get(name) ?? [];
    if (!list.includes(event)) list.push(event);
    byName.set(name, list);
  }

  // Categories by the mobs that play an event.
  const categories = new Map<string, string>();
  for (const hook of [...hooks].sort((a, b) => compare(a.entity, b.entity))) {
    if (!categories.has(hook.sound)) categories.set(hook.sound, mobSource(input, hook.entity));
  }

  const definitions: JsonObject = {};
  const written = new Map<string, string>();
  const copied = new Set<string>();
  for (const { element, event, definition } of [...events].sort((a, b) =>
    compare(a.event, b.event),
  )) {
    const name = bedrockSoundEvent(event);
    const others = (byName.get(name) ?? []).filter((other) => other !== event);
    if (others.length > 0) {
      note(
        element,
        `the sound ${event}`,
        'identifier-clash',
        `On Bedrock it would have the same name, ${name}, as the sound ${others.join(', ')}.`,
      );
      continue;
    }
    const body = rec(definition);
    const out: JsonObject = {};
    const sounds: Json[] = [];
    for (const item of Array.isArray(body.sounds) ? body.sounds : []) {
      const sound = { ...rec(item) };
      const path = typeof sound.name === 'string' ? sound.name : '';
      const match = /^assets\/([^/]+)\/sounds\/(.+)(\.[a-z0-9]+)$/.exec(path);
      const ending = match?.[3] ?? '';
      if (match === null || !facts.sounds.fileForms.includes(ending)) {
        note(
          element,
          `the sound ${event}'s file ${path}`,
          'no-component',
          'Bedrock does not play a file of this form.',
        );
        continue;
      }
      const bytes = assets.get(path);
      if (bytes === undefined) {
        note(
          element,
          `the sound ${event}'s file ${path}`,
          'missing-name',
          'The project has no such sound file.',
        );
        continue;
      }
      const target = `${folders.sounds}/${match[1]}/${match[2]}`;
      sound.name = target;
      sounds.push(sound);
      if (!copied.has(target)) {
        copied.add(target);
        files.push({
          pack: 'resources',
          path: `${target}${ending}`,
          ...(build ? { bytes } : {}),
          from: { asset: path },
        });
      }
    }
    if (sounds.length === 0) {
      note(
        element,
        `the sound ${event}`,
        'missing-name',
        'None of its sound files goes to Bedrock.',
      );
      continue;
    }
    for (const field of ['min_distance', 'max_distance'] as const) {
      if (typeof body[field] === 'number') out[field] = body[field];
    }
    const source = typeof body.category === 'string' ? body.category : categories.get(event);
    if (source !== undefined) {
      const category = facts.sounds.fromJava[source];
      if (category !== undefined && facts.sounds.categories.includes(category)) {
        out.category = category;
      } else {
        note(
          element,
          `the sound ${event}'s category`,
          'not-checked',
          `MSM has not checked Bedrock's sound category for Java's ${source} yet, so it plays without one.`,
        );
      }
    }
    out.sounds = sounds;
    definitions[name] = out;
    written.set(event, name);
  }

  // The mobs' hooks.
  const entities: JsonObject = {};
  for (const hook of [...hooks].sort(
    (a, b) => compare(a.entity, b.entity) || compare(a.event, b.event),
  )) {
    const name = written.get(hook.sound);
    if (name === undefined) {
      note(
        hook.element,
        `its ${hook.event} sound`,
        'missing-name',
        `Its sound ${hook.sound} does not go to Bedrock, so it plays nothing then.`,
      );
      continue;
    }
    const entity = rec(entities[hook.entity]);
    entity.events = { ...rec(entity.events), [hook.event]: name };
    entities[hook.entity] = entity;
  }

  if (Object.keys(definitions).length > 0) {
    const version = facts.formatVersions.sound_definitions;
    const json: JsonObject = { sound_definitions: definitions };
    if (version !== null) json.format_version = version;
    files.push({
      pack: 'resources',
      path: folders.soundDefinitions,
      ...(build ? { bytes: jsonBytes(json) } : {}),
      from: { msm: 'list' },
    });
  }
  if (Object.keys(entities).length > 0) {
    const json: JsonObject = { [facts.sounds.sections.entities]: { entities } };
    files.push({
      pack: 'resources',
      path: folders.soundsList,
      ...(build ? { bytes: jsonBytes(json) } : {}),
      from: { msm: 'list' },
    });
  }
  files.sort((a, b) => comparePaths(a.path, b.path));
  leftOut.sort(
    (a, b) =>
      compare(keyOf(a.element), keyOf(b.element)) ||
      compare(a.part ?? '', b.part ?? '') ||
      compare(a.words, b.words),
  );
  return { files, leftOut };
}
