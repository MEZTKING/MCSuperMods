import type { NeoForgeFacts, Target } from '@msm/plugin-api';
import * as current from '@msm/target-mc-26.3';
import { describe, expect, it } from 'vitest';
import { builtInTargets, targetFacts } from '../src/index';
import { createTargetRegistry, factsOf, identityOf } from '../src/registry';

/**
 * `Target.neoforge` (ADR 0159 D1, D5; plugin API 1.55.0, plan brief B1403): NeoForge as a third
 * host of a target. A test of the facts runs on the targets that have them (`targetsWith`, ADR
 * 0158's rule), never by a target's id, and a made-up target without them shows that nothing
 * breaks. Each value is read against the rules it must keep, not against itself.
 */

const TARGETS: readonly Target[] = builtInTargets.map((bundle) => bundle.target);

/** The built-in targets for which `fact` gives a value other than `undefined`. */
const targetsWith = (fact: (target: Target) => unknown): readonly Target[] =>
  TARGETS.filter((target) => fact(target) !== undefined);

const neoforgeOf = (target: Target): unknown => target.neoforge;
const WITH_NEOFORGE = targetsWith((target) => target.loadNeoForgeFacts);

/** Each target's NeoForge facts, loaded once through its hook. */
const LOADED = new Map<string, NeoForgeFacts>(
  await Promise.all(
    WITH_NEOFORGE.map(
      async (target) =>
        [target.id, await (target.loadNeoForgeFacts?.() as Promise<NeoForgeFacts>)] as const,
    ),
  ),
);

/** The loaded facts of `target`, which has the hook. */
const factsOfTarget = (target: Target): NeoForgeFacts => {
  const facts = LOADED.get(target.id);
  if (facts === undefined) throw new Error(`${target.id} has no NeoForge facts`);
  return facts;
};

/** The game version a target's engine files are named by: `mcVersion` up to the first `-`. */
const engineVersion = (mcVersion: string): string => mcVersion.split('-')[0] ?? mcVersion;

/** The next minor line of a `<major>.<minor>` release, the top of a `[<mc>,<next>)` range. */
const nextLine = (mc: string): string => {
  const [major, minor] = mc.split('.');
  return `${major}.${Number(minor) + 1}`;
};

const cases = WITH_NEOFORGE.map((target) => [target.id, target] as const);

describe('Target.neoforge', () => {
  it('is set on at least one built-in target, and never on a snapshot', () => {
    expect(WITH_NEOFORGE.length).toBeGreaterThan(0);
    for (const target of TARGETS) {
      if (target.channel === 'snapshot') expect(target.neoforge, target.id).toBeUndefined();
    }
  });

  it('holds only the channel, and the hook is set exactly beside it, not enumerable', () => {
    for (const target of TARGETS) {
      expect(target.neoforge === undefined, target.id).toBe(target.loadNeoForgeFacts === undefined);
      if (target.neoforge === undefined) continue;
      expect(['stable', 'beta']).toContain(target.neoforge);
      expect(Object.keys(target)).not.toContain('loadNeoForgeFacts');
    }
  });

  it.each(cases)(
    "%s: loads facts whose channel is the target's, the same each time",
    async (_id, target) => {
      const facts = factsOfTarget(target);
      expect(facts.channel).toBe(target.neoforge);
      expect(await target.loadNeoForgeFacts?.()).toEqual(facts);
    },
  );

  it.each(cases)('%s: names its build for its own game version', (_id, target) => {
    const neoforge = factsOfTarget(target);
    const [major, minor, patch = '0'] = engineVersion(target.mcVersion).split('.');
    if (major === '1') {
      // NeoForge numbers a 1.x build `<mc minor>.<mc patch>.<build>` (1.21.11's `21.11.<build>`).
      expect(neoforge.version).toMatch(/^\d+\.\d+\.\d+(-beta)?$/);
      expect(neoforge.version.startsWith(`${minor}.${patch}.`)).toBe(true);
      return;
    }
    // NeoForge numbers a 26.x build `<mc major>.<mc minor>.<mc patch>.<build>`.
    expect(neoforge.version).toMatch(/^\d+\.\d+\.\d+\.\d+(-beta)?$/);
    expect(neoforge.version.startsWith(`${major}.${minor}.${patch}.`)).toBe(true);
  });

  it.each(cases)('%s: is beta exactly when its build is a test build', (_id, target) => {
    const neoforge = factsOfTarget(target);
    expect(['stable', 'beta']).toContain(neoforge.channel);
    expect(neoforge.channel === 'beta').toBe(neoforge.version.endsWith('-beta'));
  });

  it.each(cases)('%s: writes ranges from the facts into neoforge.mods.toml', (_id, target) => {
    const neoforge = factsOfTarget(target);
    const mc = engineVersion(target.mcVersion);
    expect(neoforge.modsToml.minecraft).toBe(`[${mc},${nextLine(mc)})`);
    expect(neoforge.modsToml.neoforge).toBe(`[${neoforge.version},)`);
    expect(neoforge.modsToml.loaderVersion).toMatch(/^\[\d+,\)$/);
  });

  it.each(cases)('%s: pins the installer of its build by SHA-256', (_id, target) => {
    const neoforge = factsOfTarget(target);
    const { repository, group, artifact } = neoforge.maven;
    expect(repository).toMatch(/^https:\/\//);
    expect(neoforge.installer.url).toBe(
      `${repository}/${group.replaceAll('.', '/')}/${artifact}/${neoforge.version}/${artifact}-${neoforge.version}-installer.jar`,
    );
    expect(neoforge.installer.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(Number.isInteger(neoforge.installer.bytes) && neoforge.installer.bytes > 0).toBe(true);
    expect(neoforge.buildTool.pluginId).toMatch(/^[a-z]+(\.[a-z]+)+$/);
    expect(neoforge.buildTool.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(neoforge.fml).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it.each(cases)('%s: names each launcher and whether it offered the pin', (_id, target) => {
    const launchers = factsOfTarget(target).launchers;
    expect(launchers.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const one of [launchers.prism, launchers.multimc, launchers.polymc]) {
      expect(one.uid).toMatch(/^[a-z]+(\.[a-z]+)+$/);
      // A newest build is said only beside a launcher that did not offer the pinned one.
      if (one.offersPinned) expect(one.newest).toBeUndefined();
      if (one.newest !== undefined) expect(one.newest).not.toBe(factsOfTarget(target).version);
    }
    expect(launchers.official.installClientArgument).toMatch(/^--[a-z-]+$/);
    expect(launchers.official.profileFile).toMatch(/\.json$/);
  });

  it.each(
    WITH_NEOFORGE.filter((target) => LOADED.get(target.id)?.geckolib !== undefined).map(
      (t) => [t.id, t] as const,
    ),
  )('%s: gives GeckoLib its NeoForge build, the same version as the Fabric one', (_id, target) => {
    const gecko = factsOfTarget(target).geckolib;
    if (gecko === undefined) throw new Error('unreachable');
    if (target.geckolib !== undefined) {
      expect(gecko.version).toBe(target.geckolib.version);
      expect(gecko.modId).toBe(target.geckolib.modId);
    }
    expect(gecko.dependency).toBe(`[${gecko.version},)`);
    // A release when the version has no test suffix; GeckoLib's own test builds otherwise.
    expect(gecko.channel === 'release').toBe(!/-(alpha|beta)/.test(gecko.version));
    const file = gecko.file;
    expect(file.versionId).toMatch(/^[A-Za-z0-9]{8}$/);
    expect(file.fileName).toContain('neoforge');
    expect(file.fileName).toContain(gecko.version);
    expect(file.url.startsWith('https://cdn.modrinth.com/')).toBe(true);
    expect(file.url).toContain(`/versions/${file.versionId}/`);
    expect(file.url.endsWith(`/${file.fileName}`)).toBe(true);
    expect(file.sha1).toMatch(/^[0-9a-f]{40}$/);
    expect(file.sha512).toMatch(/^[0-9a-f]{128}$/);
    expect(file.size).toBeGreaterThan(0);
  });

  it('survives targetFacts as its channel, without the hook', () => {
    for (const target of WITH_NEOFORGE) {
      const facts = targetFacts(target.id) as Target | undefined;
      expect(facts?.neoforge).toBe(target.neoforge);
      expect(facts?.loadNeoForgeFacts).toBeUndefined();
    }
  });
});

describe('a target without NeoForge facts', () => {
  const { neoforge: _neoforge, ...facts } = current.target;
  const without: Target = { ...facts, id: 'mc-99.0', mcVersion: '99.0' };

  it('lists, answers and gives its facts as before', () => {
    const registry = createTargetRegistry([
      { bundle: { target: without, vendored: current.vendored } },
    ]);
    expect(registry.defaultId).toBe('mc-99.0');
    const facts99 = factsOf(registry.byId('mc-99.0'));
    expect(facts99?.id).toBe('mc-99.0');
    expect(facts99?.neoforge).toBeUndefined();
    expect('neoforge' in (facts99 ?? {})).toBe(false);
    expect(identityOf(without)).toEqual(
      identityOf({ ...current.target, id: 'mc-99.0', mcVersion: '99.0' }),
    );
  });

  it('is left out where a test asks for the facts, and kept everywhere else', () => {
    const among = [...TARGETS, without];
    const withFacts = among.filter((target) => neoforgeOf(target) !== undefined);
    expect(withFacts).not.toContain(without);
    expect(among.filter((target) => neoforgeOf(target) === undefined)).toContain(without);
    // Its other hosts' facts are untouched.
    expect(without.fabric).toEqual(current.target.fabric);
    expect(without.paper).toEqual(current.target.paper);
  });
});
