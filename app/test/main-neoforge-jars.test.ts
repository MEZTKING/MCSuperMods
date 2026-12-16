/**
 * The jars a NeoForge mod jar nests, found by main (ADR 0159 D5, D6; B1412): the NeoForge
 * `msm_runtime` through `runtime-jar.ts`' NeoForge lookup (B1411, tested there), never a Fabric
 * runtime and never for a version without NeoForge; GeckoLib's NeoForge jar from the target's NeoForge facts
 * through the GeckoLib download service. Made-up targets and jars only.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GeckolibFacts, NeoForgeFacts, Target } from '@msm/plugin-api';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNeoForgeJarsService } from '../src/main/platform/exports';

let temp: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-neoforge-jars-'));
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

const bytes = (text: string) => new TextEncoder().encode(text);

const geckolibJar = bytes('made-up geckolib neoforge');

/** A made-up target with NeoForge facts (or without, `neoforge: false`). */
function target(neoforge = true): Target {
  const facts = {
    geckolib: {
      version: '9.9.9',
      channel: 'release',
      modId: 'geckolib',
      dependency: '[9.9.9,)',
      file: {
        versionId: 'AbCdEfGh',
        fileName: 'geckolib-neoforge-99.0-9.9.9.jar',
        url: 'https://example.invalid/geckolib-neoforge-99.0-9.9.9.jar',
        sha1: '0'.repeat(40),
        sha512: createHash('sha512').update(geckolibJar).digest('hex'),
        size: geckolibJar.length,
      },
    },
  } as unknown as NeoForgeFacts;
  return {
    id: 'mc-99.0',
    mcVersion: '99.0',
    ...(neoforge ? { neoforge: 'beta', loadNeoForgeFacts: async () => facts } : {}),
  } as unknown as Target;
}

describe('createNeoForgeJarsService (B1412)', () => {
  const service = (
    targets: Record<string, Target>,
    runtime: { devLibsDir: string } | undefined,
    downloads: GeckolibFacts[],
  ) =>
    createNeoForgeJarsService({
      target: (id) => targets[id],
      runtime:
        runtime === undefined
          ? undefined
          : { isPackaged: false, resourcesPath: temp, devLibsDir: runtime.devLibsDir },
      geckolib: (facts) => ({
        jar: async (targetId) => {
          const found = facts(targetId);
          if (found === undefined) return null;
          downloads.push(found);
          return geckolibJar;
        },
      }),
    });

  it('serves the runtime only for a version with NeoForge', async () => {
    const libs = join(temp, 'libs');
    await mkdir(libs);
    await writeFile(join(libs, 'msm_runtime-1.0.0+mc99.0-neoforge.jar'), bytes('neoforge'));
    await writeFile(join(libs, 'msm_runtime-2.0.0+mc99.0.jar'), bytes('fabric'));
    const jars = service(
      { 'mc-99.0': target(), 'mc-98.0': { ...target(false), mcVersion: '99.0' } as Target },
      { devLibsDir: libs },
      [],
    );
    expect(await jars.runtimeJar('mc-99.0')).toEqual(bytes('neoforge'));
    expect(await jars.runtimeJar('mc-98.0')).toBeNull();
    expect(await jars.runtimeJar('mc-0.0')).toBeNull();
    expect(await service({ 'mc-99.0': target() }, undefined, []).runtimeJar('mc-99.0')).toBeNull();
  });

  it('downloads GeckoLib’s NeoForge build from the version’s NeoForge facts', async () => {
    const downloads: GeckolibFacts[] = [];
    const jars = service({ 'mc-99.0': target(), 'mc-98.0': target(false) }, undefined, downloads);
    expect(await jars.geckolibJar('mc-99.0')).toEqual(geckolibJar);
    expect(downloads.map((facts) => [facts.fileName, facts.url])).toEqual([
      [
        'geckolib-neoforge-99.0-9.9.9.jar',
        'https://example.invalid/geckolib-neoforge-99.0-9.9.9.jar',
      ],
    ]);
    expect(await jars.geckolibJar('mc-98.0')).toBeNull();
  });
});
