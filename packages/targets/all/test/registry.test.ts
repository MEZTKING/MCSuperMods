import type { TargetFacts } from '@msm/plugin-api';
import * as current from '@msm/target-mc-26.3';
import { describe, expect, it } from 'vitest';
import {
  createTargetRegistry,
  identityOf,
  type OlderTargetSource,
  readVendoredJson,
  type TargetBundle,
  type TargetModule,
} from '../src/registry';
import { identity } from './fixtures/older-target/identity';

/** The registry both builds answer from (ADR 0158 A2), with made-up targets. */

const bundleWith = (facts: Partial<TargetFacts>): TargetBundle => ({
  target: { ...current.target, ...facts },
  vendored: current.vendored,
});

const fullOf = (source: OlderTargetSource): TargetModule => ({
  target: { ...current.target, ...source.identity },
  vendored: current.vendored,
});

describe('createTargetRegistry', () => {
  it('lists the targets as given and picks the first current release as the default', () => {
    const older = bundleWith({ id: 'mc-1.90.1', mcVersion: '1.90.1', support: 'older' });
    const snapshot = bundleWith({ id: 'mc-99.1-snapshot-1', channel: 'snapshot' });
    const release = bundleWith({ id: 'mc-99.0' });
    const registry = createTargetRegistry([
      { bundle: snapshot },
      { bundle: release },
      { bundle: older },
    ]);
    expect(registry.list().map((bundle) => bundle.target.id)).toEqual([
      'mc-99.1-snapshot-1',
      'mc-99.0',
      'mc-1.90.1',
    ]);
    expect(registry.choices.map((identity) => identity.id)).toEqual([
      'mc-99.1-snapshot-1',
      'mc-99.0',
      'mc-1.90.1',
    ]);
    expect(registry.defaultId).toBe('mc-99.0');
  });

  it('refuses a list with no current release', () => {
    const older = bundleWith({ id: 'mc-1.90.1', support: 'older' });
    const snapshot = bundleWith({ id: 'mc-99.1-snapshot-1', channel: 'snapshot' });
    expect(() => createTargetRegistry([{ bundle: snapshot }, { bundle: older }])).toThrow();
  });

  it('loads an older target once, answers it after, and tries again after a failure', async () => {
    let attempts = 0;
    const source: OlderTargetSource = {
      identity,
      load: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('chunk failed');
        return fullOf(source);
      },
    };
    const registry = createTargetRegistry([{ bundle: bundleWith({ id: 'mc-99.0' }) }, source]);
    expect(registry.choices.map((one) => one.id)).toEqual(['mc-99.0', identity.id]);
    expect(registry.byId(identity.id)).toBeUndefined();
    await expect(registry.load(identity.id)).rejects.toThrow('chunk failed');
    expect(registry.byId(identity.id)).toBeUndefined();
    const bundle = await registry.load(identity.id);
    expect(bundle?.target.id).toBe(identity.id);
    expect(registry.byId(identity.id)).toBe(bundle);
    expect(registry.list().at(-1)).toBe(bundle);
    expect(attempts).toBe(2);
    expect(await registry.load('mc-0.0')).toBeUndefined();
  });

  it("gives an identity of a target's identity facts only", () => {
    const facts = identityOf(current.target);
    expect(Object.keys(facts).sort()).toEqual(
      ['channel', 'dataVersion', 'folders', 'id', 'java', 'mcVersion', 'packFormats'].sort(),
    );
    expect(identityOf({ ...current.target, support: 'older' }).support).toBe('older');
  });
});

describe('readVendoredJson', () => {
  it('names a vendored file the bundle does not have', async () => {
    // mc-26.3 vendors its change set from mc-1.21.11 (B1381); a bundle without it.
    const {
      changesGenerated: _generated,
      changesVanillaFiles: _files,
      ...vendored
    } = current.vendored;
    const bundle: TargetBundle = { target: current.target, vendored };
    await expect(
      readVendoredJson(bundle, 'changesGenerated', async () => new Uint8Array()),
    ).rejects.toThrow(/has no vendored file changesGenerated/);
  });
});
