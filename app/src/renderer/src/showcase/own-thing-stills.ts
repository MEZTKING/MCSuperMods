/**
 * **Pictures of my things** for the Modrinth gallery (ADR 0152 D7; B1262): the drawn still of
 * each of the mod's own things that has a picture of its own, made with {@link ownStill} as
 * Home's cards make theirs (a block picture first drawn as a cube). A thing whose picture is a
 * model's skin sheet, or that has none, gives no still. Publish to Modrinth's dialog passes
 * {@link ownThingStills} to `publish/pictures.ts`' `pictureCandidates`.
 *
 * Lazy: only the Publish dialog imports it.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { ExampleProject, Target } from '@msm/plugin-api';
import { THING_KINDS } from '../components/home/things';
import { thingSections } from '../components/thing-picker/thing-sources';
import type { ThingStill } from '../publish/pictures';
import { CANVAS_CODEC, ownStill, type StillCodec, type StillSize } from './drawn-still';

/** The size of a thing's still offered for the gallery. */
export const THING_STILL_SIZE: StillSize = Object.freeze({ width: 1280, height: 720 });

/** The most things whose stills are drawn (each is drawn once per session and size). */
export const MAX_THING_STILLS = 24;

/** A short signature of some bytes (FNV-1a), so a changed picture draws a new still. */
function signature(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return `${bytes.length.toString(36)}.${hash.toString(36)}`;
}

/**
 * The drawn stills of `project`'s own things on `target`, in Home's order of kinds, at most
 * {@link MAX_THING_STILLS}. A picture that cannot be read or drawn is left out.
 */
export async function ownThingStills(
  project: Project,
  target: Target,
  readAsset: (namespace: string, path: string) => Promise<Uint8Array>,
  codec: StillCodec = CANVAS_CODEC,
  size: StillSize = THING_STILL_SIZE,
): Promise<ThingStill[]> {
  const texturesFolder = target.folders.resource.textures;
  const out: ThingStill[] = [];
  const seen = new Set<string>();
  for (const { kind, sort } of THING_KINDS) {
    const sections = thingSections({
      project,
      registries: { ids: () => [] as readonly string[] },
      sort,
      texturesFolder,
      projectOnly: true,
      kinds: [kind],
    });
    for (const thing of sections.flatMap((section) => section.things)) {
      if (out.length >= MAX_THING_STILLS) return out;
      const key = `${kind} ${thing.id}`;
      const picture = thing.picture;
      if (picture?.from !== 'project' || seen.has(key)) continue;
      seen.add(key);
      // `assets/<namespace>/<path>`
      const [, namespace, ...rest] = picture.assetPath.split('/');
      const path = rest.join('/');
      if (namespace === undefined || path === '') continue;
      try {
        const bytes = await readAsset(namespace, path);
        const example: ExampleProject = {
          id: `msm-own-thing:${key}:${signature(bytes)}`,
          title: thing.name,
          description: thing.name,
          kind,
          category: 'My things',
          requiresKinds: [],
          build: () => ({ elements: [], assets: [{ namespace, path, bytes }] }),
        };
        const still = await ownStill(example, target, codec, size);
        if (still !== null) out.push({ key, name: thing.name, url: still.url });
      } catch {
        // A picture that cannot be read or drawn is left out.
      }
    }
  }
  return out;
}
