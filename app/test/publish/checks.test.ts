import type { Problem } from '@msm/core';
import { SEPARATE_RUNTIME_OPTION } from '@msm/exporters';
import { describe, expect, it } from 'vitest';
import type { BuiltRoute } from '../../src/renderer/src/publish/build-files';
import {
  type PublishCheckInput,
  publishBlocked,
  publishChecks,
} from '../../src/renderer/src/publish/checks';
import { SEPARATE_RUNTIME_REFUSED } from '../../src/renderer/src/publish/dependencies';
import type { PublishForm } from '../../src/renderer/src/publish/plan';
import { madeUpBuilt, withGeckolib } from './publish-fixture';

const MOD_JSON = {
  depends: { 'fabric-api': '*' },
  id: 'ruby',
  jars: [{ file: 'META-INF/jars/msm_runtime-0.1.0-test.jar' }],
};

const NEW_FORM: PublishForm = {
  where: {
    kind: 'new',
    slug: 'ruby-things',
    title: 'Ruby Things',
    summary: 'Adds rubies.',
    body: '# Ruby Things',
    categories: ['decoration'],
    additionalCategories: [],
    licenceId: 'MIT',
    licenceUrl: null,
  },
  version: { number: '1.0.0', changelog: 'First.', type: 'release' },
  routes: ['fabric-mod'],
};

function input(change: Partial<PublishCheckInput> = {}): PublishCheckInput {
  return {
    form: NEW_FORM,
    target: withGeckolib(),
    built: [madeUpBuilt('fabric-mod', { modJson: MOD_JSON })],
    licence: 'MIT',
    taken: new Set(),
    icon: null,
    gallery: [],
    modrinthGameVersions: null,
    ...change,
  };
}

const ids = (change: Partial<PublishCheckInput> = {}) =>
  publishChecks(input(change)).map((check) => `${check.level}:${check.id}`);

const error = (message: string): Problem => ({ severity: 'error', code: 'made.up', message });

describe('publishChecks (ADR 0152 D12)', () => {
  it('lets a clean new project through, saying Fabric API and the draft', () => {
    const checks = publishChecks(input());
    expect(checks.map((check) => `${check.level}:${check.id}`)).toEqual([
      'says:fabric-mod.fabric-api',
      'says:draft',
    ]);
    expect(publishBlocked(checks)).toBe(false);
    expect(checks.find((check) => check.id === 'draft')?.sentence).toBe(
      'Your new project starts as a draft: only you see it until you submit it for review on Modrinth.',
    );
  });

  it('blocks a route with export errors and lists them', () => {
    const built: BuiltRoute = {
      route: 'fabric-mod',
      report: { ok: false, problems: [error('one'), error('two')], files: [] },
    };
    const check = publishChecks(input({ built: [built] }))[0];
    expect(check).toMatchObject({
      id: 'fabric-mod.errors',
      level: 'blocks',
      sentence: 'The Fabric mod has 2 problems to fix before it can be published.',
    });
    expect(check?.problems).toHaveLength(2);
  });

  it('blocks a ticked route with no file or not built', () => {
    expect(
      ids({ built: [{ route: 'fabric-mod', report: { ok: true, problems: [], files: [] } }] }),
    ).toContain('blocks:fabric-mod.no-file');
    expect(ids({ built: [] })).toContain('blocks:fabric-mod.not-built');
    const looks: BuiltRoute = madeUpBuilt('data-pack', {
      resources: { report: { ok: true, problems: [], files: [] } },
    });
    expect(ids({ form: { ...NEW_FORM, routes: ['data-pack'] }, built: [looks] })).toContain(
      'blocks:data-pack.no-file',
    );
  });

  it('blocks a Fabric mod without the runtime inside', () => {
    expect(ids({ built: [madeUpBuilt('fabric-mod', { modJson: { id: 'ruby' } })] })).toContain(
      'blocks:fabric-mod.runtime',
    );
  });

  it('blocks a missing licence, title, summary or address, and a taken address', () => {
    const where = NEW_FORM.where as Extract<PublishForm['where'], { kind: 'new' }>;
    expect(ids({ licence: null })).toContain('blocks:licence');
    const blank = { ...NEW_FORM, where: { ...where, title: ' ', summary: '', slug: 'x' } };
    expect(ids({ form: blank })).toEqual(
      expect.arrayContaining(['blocks:title', 'blocks:summary', 'blocks:slug']),
    );
    const taken = publishChecks(input({ slugFree: false })).find(
      (check) => check.id === 'slug.taken',
    );
    expect(taken?.sentence).toBe(
      'Another project on Modrinth already has the address ruby-things.',
    );
  });

  it('blocks a version number the project already has', () => {
    expect(ids({ taken: new Set(['1.0.0']) })).toContain('blocks:version');
  });

  it('blocks a version on a project whose team the token’s owner is not on', () => {
    const form: PublishForm = { ...NEW_FORM, where: { kind: 'existing', projectId: 'AbCd1234' } };
    expect(ids({ form, member: false })).toContain('blocks:member');
    expect(ids({ form, member: true })).not.toContain('blocks:member');
    expect(ids({ form, licence: null })).not.toContain('blocks:licence');
    expect(ids({ form })).not.toContain('says:draft');
  });

  it('blocks pictures larger than Modrinth takes', () => {
    const big = (size: number) => ({ ext: 'png' as const, bytes: new Uint8Array(size) });
    expect(
      ids({ icon: big(256 * 1024 + 1), gallery: [big(10), big(5 * 1024 * 1024 + 1)] }),
    ).toEqual(expect.arrayContaining(['blocks:icon.size', 'blocks:gallery.1.size']));
    expect(ids({ icon: big(256 * 1024), gallery: [big(5 * 1024 * 1024)] })).not.toEqual(
      expect.arrayContaining(['blocks:icon.size']),
    );
  });

  it('blocks a game version Modrinth does not list, once the list is read', () => {
    const target = withGeckolib();
    expect(ids({ modrinthGameVersions: ['made-up'] })).toContain('blocks:game-version');
    expect(ids({ modrinthGameVersions: [target.mcVersion] })).not.toContain('blocks:game-version');
  });

  it('blocks when no route is ticked', () => {
    expect(ids({ form: { ...NEW_FORM, routes: [] } })).toContain('blocks:routes.none');
  });

  it('says what the data pack leaves out, the separate runtime refused and a number unlike 1.2.0', () => {
    const leftOut: Problem = {
      severity: 'warning',
      code: 'export.mod-only-reference',
      message: 'left out',
    };
    const checks = publishChecks(
      input({
        form: {
          ...NEW_FORM,
          routes: ['fabric-mod', 'data-pack'],
          version: { ...NEW_FORM.version, number: 'first' },
        },
        built: [
          madeUpBuilt('fabric-mod', { modJson: MOD_JSON }),
          madeUpBuilt('data-pack', {
            report: {
              ok: true,
              problems: [leftOut, { ...leftOut, code: 'rules.needs-jar' }],
              files: [],
            },
          }),
        ],
        jarOptions: { [SEPARATE_RUNTIME_OPTION]: true },
      }),
    );
    const said = Object.fromEntries(checks.map((check) => [check.id, check.sentence]));
    expect(said['data-pack.left-out']).toBe(
      'The data pack leaves out 2 things only the Fabric mod carries.',
    );
    expect(said['fabric-mod.separate-runtime']).toBe(SEPARATE_RUNTIME_REFUSED);
    expect(said['version.semver']).toBe(
      'Modrinth would rather have numbers like 1.2.0; yours can still be used.',
    );
    expect(publishBlocked(checks)).toBe(false);
  });

  it('lists the blocking checks before the ones it only says', () => {
    const levels = publishChecks(input({ licence: null, taken: new Set(['1.0.0']) })).map(
      (check) => check.level,
    );
    expect(levels).toEqual([...levels].sort());
  });
});
