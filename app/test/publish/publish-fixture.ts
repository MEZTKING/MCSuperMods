/**
 * Made-up mods for the publish plan's tests (B1264): sessions over a memory file system with a
 * stand-in runtime and GeckoLib jar (a few bytes, never MCSuperMods' or GeckoLib's real files),
 * and the built-in targets picked by their facts, never by a version literal.
 */

import { createMemoryFileSystem, type Project } from '@msm/core';
import type { PublishRoute } from '@msm/interop';
import type { Target } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import type { BuiltRoute } from '../../src/renderer/src/publish/build-files';
import { targetWith, targetWithout } from '../helpers/target-with';
import { newSession } from '../session-fixture';

/** A stand-in for the runtime jar: the end of an empty zip and three bytes. */
export const RUNTIME_BYTES = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]);

/** A stand-in for the NeoForge runtime jar (ADR 0159 D6). */
export const NEOFORGE_RUNTIME_BYTES = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 4, 5, 6]);

/** A stand-in for the GeckoLib jar. */
export const GECKOLIB_BYTES = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 9, 9, 9]);

/** The built-in target by id. */
export function target(id: string): Target {
  const found = targetById(id)?.target;
  if (found === undefined) throw new Error(`Unknown target ${id}`);
  return found;
}

/** A target with GeckoLib, and a made-up one without it (every built-in target has GeckoLib since B1219). */
export const withGeckolib = (): Target => target(targetWith('geckolib'));
export const withoutGeckolib = (): Target => {
  const { geckolib: _geckolib, ...rest } = withGeckolib();
  return rest;
};
/** A target with Paper and one without. */
export const withPaper = (): Target => target(targetWith('paper'));
export const withoutPaper = (): Target => target(targetWithout('paper'));

/** What a made-up mod holds. */
export interface MadeUpMod {
  blocks?: boolean;
  mob?: boolean;
  /** The mob's `renderer` (ADR 0072 D4); absent means `auto`. */
  mobRenderer?: 'geckolib' | 'vanilla';
  data?: boolean;
  looks?: boolean;
  /** The project folder; its last part is the mod's name. */
  folder?: string;
  targetId?: string;
}

/** A session with a made-up mod open. */
export async function openMod(mod: MadeUpMod = {}) {
  const fs = createMemoryFileSystem();
  const { session, platform } = newSession(
    fs,
    mod.folder === undefined ? {} : { directory: mod.folder },
    { validationDelay: 0 },
  );
  platform.exports = {
    ...platform.exports,
    runtimeJar: async () => RUNTIME_BYTES,
    geckolibJar: async () => GECKOLIB_BYTES,
    neoforgeRuntimeJar: async () => NEOFORGE_RUNTIME_BYTES,
    neoforgeGeckolibJar: async () => GECKOLIB_BYTES,
  };
  const opened = await session.newProject(
    mod.targetId === undefined ? {} : { targetId: mod.targetId },
  );
  if (!opened.ok) throw new Error('The made-up mod did not open.');
  const ns = session.snapshot.project?.namespaces[0]?.name ?? 'demo';
  if (mod.blocks === true) {
    session.addElement({
      id: `${ns}:ruby_block`,
      kind: 'msm:block',
      data: { display_name: 'Ruby Block', format: 1, model: 'minecraft:block/stone' },
    });
  }
  if (mod.data === true) {
    session.addElement({
      id: `${ns}:greet`,
      kind: 'minecraft:function',
      data: { lines: ['say hi'] },
    });
  }
  if (mod.looks === true) {
    session.addElement({
      id: `${ns}:en_us`,
      kind: 'minecraft:lang',
      data: { 'demo.greeting': 'Hello' },
    });
  }
  if (mod.mob === true) addMob(session, ns, mod.mobRenderer);
  await session.flushValidation();
  return { session, fs, ns };
}

type Session = Awaited<ReturnType<typeof newSession>>['session'];

/** One animated mob with its geo model and animations (as the Fabric jar's tests make it). */
function addMob(session: Session, ns: string, renderer?: 'geckolib' | 'vanilla'): void {
  session.addElement({
    id: `${ns}:entity/gloom`,
    kind: 'msm:geo_model',
    data: {
      format_version: '1.12.0',
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.gloom', texture_width: 64, texture_height: 64 },
          bones: [{ name: 'body', pivot: [0, 0, 0] }],
        },
      ],
    },
  });
  session.addElement({
    id: `${ns}:entity/gloom_animations`,
    kind: 'msm:animation',
    data: {
      format_version: '1.8.0',
      animations: { idle: { loop: true, animation_length: 1, bones: {} } },
    },
  });
  session.addElement({
    id: `${ns}:gloom`,
    kind: 'msm:entity',
    data: {
      format: 1,
      category: 'monster',
      size: { width: 0.6, height: 1.8 },
      spawn_egg: false,
      components: {
        'msm:animated_model': {
          model: `${ns}:entity/gloom`,
          animations: `${ns}:entity/gloom_animations`,
          texture: `${ns}:entity/gloom`,
          idle: 'idle',
          ...(renderer === undefined ? {} : { renderer }),
        },
      },
    },
  });
}

/** The open project, or a failure. */
export function projectOf(session: Session): Project {
  const project = session.snapshot.project;
  if (project === null) throw new Error('No project is open.');
  return project;
}

/** A made-up built route: a few bytes and a clean report. */
export function madeUpBuilt(route: PublishRoute, extra: Partial<BuiltRoute> = {}): BuiltRoute {
  return {
    route,
    report: { ok: true, problems: [], files: [] },
    data: new TextEncoder().encode(`made-up ${route}`),
    ...extra,
  };
}
