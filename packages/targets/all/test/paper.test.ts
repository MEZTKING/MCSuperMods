import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtInTargets, targetById, targetFacts } from '../src/index';

/**
 * `Target.paper` (ADR 0134 D1; plugin API 1.37.0, plan brief B782): Paper as a second host of a
 * target. A target has the facts only when PaperMC publishes a STABLE build for its version, so
 * the snapshot target has none. Where `engine-paper/versions/<mc>.properties` exists (the one copy
 * Gradle reads, B781), its `paper_api`, `paper_api_version` and `paper_build` equal the target's.
 */

const ENGINE_PAPER_VERSIONS = new URL('../../../../engine-paper/versions/', import.meta.url);

/** The keys and values of a Java properties file (comments and blank lines left out). */
function readProperties(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('!')) continue;
    const at = line.search(/[=:]/);
    if (at < 0) continue;
    out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return out;
}

/** The game version a target's engine files are named by: `mcVersion` up to the first `-`. */
function engineVersion(mcVersion: string): string {
  return mcVersion.split('-')[0] ?? mcVersion;
}

const TARGETS = builtInTargets.map((bundle) => bundle.target);
const WITH_PAPER = TARGETS.filter((target) => target.paper !== undefined);

describe('Target.paper', () => {
  it('is set on the release target and absent on the snapshot target', () => {
    expect(targetById('mc-26.3')?.target.paper).toBeDefined();
    expect(targetById('mc-26.4')?.target.paper).toBeUndefined();
  });

  it('is never set on a snapshot target', () => {
    for (const target of TARGETS) {
      if (target.channel === 'snapshot') expect(target.paper, target.id).toBeUndefined();
    }
  });

  it.each(WITH_PAPER.map((target) => [target.id, target] as const))(
    '%s: names the pinned build in the API version and gives a SHA-256',
    (_id, target) => {
      const paper = target.paper;
      if (paper === undefined) throw new Error('unreachable');
      expect(Number.isInteger(paper.minBuild) && paper.minBuild > 0).toBe(true);
      expect(paper.api.endsWith(`build.${paper.minBuild}-stable`)).toBe(true);
      expect(paper.api.startsWith(`${paper.apiVersion}.`)).toBe(true);
      expect(paper.apiVersion).toBe(engineVersion(target.mcVersion));
      expect(paper.sha256).toMatch(/^[0-9a-f]{64}$/);
    },
  );

  it('survives targetFacts, which strips hooks only', () => {
    for (const target of WITH_PAPER) {
      expect(targetFacts(target.id)?.paper).toEqual(target.paper);
    }
  });
});

describe('engine-paper/versions against Target.paper', () => {
  const withFile = WITH_PAPER.filter((target) =>
    existsSync(new URL(`${engineVersion(target.mcVersion)}.properties`, ENGINE_PAPER_VERSIONS)),
  );

  if (withFile.length === 0) {
    it.todo(
      'engine-paper/versions/<mc>.properties is not in this tree yet (B781): turn this check on once it lands',
    );
    return;
  }

  it.each(withFile.map((target) => [target.id, target] as const))(
    '%s: paper_api, paper_api_version and paper_build equal the target',
    (_id, target) => {
      const file = new URL(`${engineVersion(target.mcVersion)}.properties`, ENGINE_PAPER_VERSIONS);
      const properties = readProperties(readFileSync(file, 'utf8'));
      expect(properties.paper_api).toBe(target.paper?.api);
      expect(properties.paper_api_version).toBe(target.paper?.apiVersion);
      expect(properties.paper_build).toBe(String(target.paper?.minBuild));
    },
  );

  it('has no versions file for a target without Paper facts', () => {
    for (const target of TARGETS.filter((each) => each.paper === undefined)) {
      const file = new URL(`${engineVersion(target.mcVersion)}.properties`, ENGINE_PAPER_VERSIONS);
      expect(existsSync(file), target.id).toBe(false);
    }
  });
});
