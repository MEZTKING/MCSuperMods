import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APP_POINT_NAMES,
  CONTENT_CAPABILITIES,
  isPermittedHost,
  MANIFEST_VERSION,
  type PluginManifestV2,
  validateManifest,
} from '../src/index';

const sample = JSON.parse(
  readFileSync(new URL('../../../fixtures/sample-plugin/msm-plugin.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const v1 = (changes: Record<string, unknown> = {}): Record<string, unknown> => {
  const manifest: Record<string, unknown> = { ...sample, ...changes };
  for (const [key, value] of Object.entries(changes)) if (value === undefined) delete manifest[key];
  return manifest;
};

const v2 = (changes: Record<string, unknown> = {}): Record<string, unknown> =>
  v1({ manifestVersion: 2, apiVersion: '^1.31.0', ...changes });

/**
 * Version 1 cases with the outcome the app's zod schema (`pluginManifestSchema`) gives them;
 * B842 replays this table against the schema so the two cannot drift.
 */
const V1_TABLE: [name: string, manifest: unknown, ok: boolean, path?: string][] = [
  ['the sample plugin', v1(), true],
  [
    'no optional fields',
    v1({
      description: undefined,
      author: undefined,
      licence: undefined,
      homepage: undefined,
      schemas: undefined,
    }),
    true,
  ],
  ['not an object', [], false, ''],
  ['null', null, false, ''],
  ['an unknown field', v1({ colour: 'red' }), false, ''],
  ['a permissions field in version 1', v1({ permissions: [] }), false, ''],
  ['manifestVersion 3', v1({ manifestVersion: 3 }), false, '/manifestVersion'],
  ['a capital in the id', v1({ id: 'Sample.greetings' }), false, '/id'],
  ['an id of 65 characters', v1({ id: `a${'b'.repeat(64)}` }), false, '/id'],
  ['the msm namespace', v1({ id: 'msm.greetings' }), false, '/id'],
  ['the minecraft namespace', v1({ id: 'minecraft' }), false, '/id'],
  ['an empty name', v1({ name: '   ' }), false, '/name'],
  ['a name of 81 characters', v1({ name: 'n'.repeat(81) }), false, '/name'],
  ['a version that is not semver', v1({ version: '1.0' }), false, '/version'],
  ['a pre-release version', v1({ version: '1.0.0-beta.1+build.5' }), true],
  ['an API range with a quote', v1({ apiVersion: '^1.0.0"' }), false, '/apiVersion'],
  ['an API range with spaces around it', v1({ apiVersion: ' >=1.0.0 <2.0.0 ' }), true],
  ['an absolute main', v1({ main: '/main.js' }), false, '/main'],
  ['a main outside the folder', v1({ main: '../main.js' }), false, '/main'],
  ['a main with backslashes', v1({ main: 'dist\\main.js' }), false, '/main'],
  [
    'seventeen schemas',
    v1({ schemas: Array.from({ length: 17 }, (_, i) => `s${i}.json`) }),
    false,
    '/schemas',
  ],
  ['a schema outside the folder', v1({ schemas: ['../x.json'] }), false, '/schemas/0'],
  [
    'an unknown capability',
    v1({ capabilities: ['elementKinds', 'themes'] }),
    false,
    '/capabilities/1',
  ],
  ['commands in version 1', v1({ capabilities: ['commands'] }), false, '/capabilities/0'],
  ['no capabilities', v1({ capabilities: undefined }), false, '/capabilities'],
  ['every content capability', v1({ capabilities: [...CONTENT_CAPABILITIES] }), true],
  ['an http homepage', v1({ homepage: 'http://example.com' }), false, '/homepage'],
  ['a long description', v1({ description: 'd'.repeat(1001) }), false, '/description'],
  ['an author that is a number', v1({ author: 7 }), false, '/author'],
  ['a long licence', v1({ licence: 'l'.repeat(101) }), false, '/licence'],
];

describe('validateManifest, version 1 (agrees with the app schema)', () => {
  it.each(V1_TABLE)('%s', (_name, manifest, ok, path) => {
    const result = validateManifest(manifest);
    expect(result.ok).toBe(ok);
    if (!result.ok && path !== undefined) {
      expect(result.problems.map((problem) => problem.path)).toContain(path);
      expect(result.problems.every((problem) => problem.code === 'plugin.manifest-invalid')).toBe(
        true,
      );
    }
  });

  it('normalises as the schema does', () => {
    const result = validateManifest(
      v1({ name: '  Greetings ', apiVersion: ' ^1.0.0 ', schemas: undefined }),
    );
    expect(result).toEqual({
      ok: true,
      manifest: { ...v1({ schemas: [] }), name: 'Greetings', apiVersion: '^1.0.0' },
    });
  });

  it('reports every problem at once', () => {
    const result = validateManifest(v1({ id: 'X', name: '', main: '/m.js' }));
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.problems.map((problem) => problem.path)).toEqual(['/id', '/name', '/main']);
  });
});

describe('validateManifest, version 2', () => {
  it('accepts a full version 2 manifest', () => {
    const manifest = v2({
      capabilities: ['elementKinds', ...APP_POINT_NAMES],
      experimental: [...APP_POINT_NAMES],
      permissions: [
        'project:read',
        'assets:read',
        'project:write',
        { code: 'network', hosts: ['api.example.com', 'cdn.example.org'] },
        'files:pick',
        'clipboard:write',
        'storage',
        'ai:tools',
        'game:hooks',
      ],
      viewKit: 1,
      locales: ['locales/de.json', 'locales/en-GB.json'],
      data: 'data.json',
    });
    const result = validateManifest(manifest);
    expect(result).toEqual({ ok: true, manifest });
    expect(MANIFEST_VERSION).toBe(2);
    if (result.ok) {
      const typed: PluginManifestV2 = result.manifest as PluginManifestV2;
      expect(typed.permissions).toHaveLength(9);
    }
  });

  it('accepts a version 2 manifest with no permissions and content points only', () => {
    expect(validateManifest(v2()).ok).toBe(true);
  });

  const V2_TABLE: [name: string, changes: Record<string, unknown>, path: string][] = [
    ['an unknown permission', { permissions: ['camera'] }, '/permissions/0'],
    ['network without hosts', { permissions: ['network'] }, '/permissions/0'],
    [
      'network with no host',
      { permissions: [{ code: 'network', hosts: [] }] },
      '/permissions/0/hosts',
    ],
    [
      'a wildcard host',
      { permissions: [{ code: 'network', hosts: ['*.example.com'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'an address literal',
      { permissions: [{ code: 'network', hosts: ['127.0.0.1'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'localhost',
      { permissions: [{ code: 'network', hosts: ['localhost'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'a host with a port',
      { permissions: [{ code: 'network', hosts: ['example.com:443'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'a host with a scheme',
      { permissions: [{ code: 'network', hosts: ['https://example.com'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'a host in capitals',
      { permissions: [{ code: 'network', hosts: ['Example.com'] }] },
      '/permissions/0/hosts/0',
    ],
    [
      'twenty-one hosts',
      {
        permissions: [
          { code: 'network', hosts: Array.from({ length: 21 }, (_, i) => `h${i}.example.com`) },
        ],
      },
      '/permissions/0/hosts',
    ],
    [
      'a host twice',
      { permissions: [{ code: 'network', hosts: ['a.example.com', 'a.example.com'] }] },
      '/permissions/0/hosts/1',
    ],
    [
      'a field beside the hosts',
      { permissions: [{ code: 'network', hosts: ['a.example.com'], all: true }] },
      '/permissions/0',
    ],
    ['a permission twice', { permissions: ['storage', 'storage'] }, '/permissions/1'],
    ['an experimental point not listed', { capabilities: ['commands'] }, '/experimental'],
    [
      'an unknown experimental point',
      { capabilities: ['commands'], experimental: ['commands', 'menus'] },
      '/experimental/1',
    ],
    [
      'AI tools without ai:tools',
      { capabilities: ['aiTools'], experimental: ['aiTools'] },
      '/permissions',
    ],
    [
      'export steps without game:hooks',
      { capabilities: ['exportSteps'], experimental: ['exportSteps'] },
      '/permissions',
    ],
    [
      'views without a kit version',
      { capabilities: ['views'], experimental: ['views'] },
      '/viewKit',
    ],
    ['a kit version from the future', { viewKit: 2 }, '/viewKit'],
    ['a kit version that is not whole', { viewKit: 1.5 }, '/viewKit'],
    ['a locale outside locales/', { locales: ['de.json'] }, '/locales/0'],
    ['a locale twice', { locales: ['locales/de.json', 'locales/de.json'] }, '/locales/1'],
    ['a data file outside the folder', { data: '../data.json' }, '/data'],
    ['an unknown capability', { capabilities: ['menus'] }, '/capabilities/0'],
    ['an unknown field', { theme: 'dark' }, ''],
  ];

  it.each(V2_TABLE)('refuses %s', (_name, changes, path) => {
    const result = validateManifest(v2(changes));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((problem) => problem.path)).toContain(path);
  });

  it('checks hosts as exact names', () => {
    expect(isPermittedHost('api.example.com')).toBe(true);
    expect(isPermittedHost('xn--bcher-kva.example')).toBe(true);
    expect(isPermittedHost('2130706433')).toBe(false);
    expect(isPermittedHost('10.0.0.1')).toBe(false);
    expect(isPermittedHost('[::1]')).toBe(false);
    expect(isPermittedHost('example.com.')).toBe(false);
    expect(isPermittedHost('-bad.example.com')).toBe(false);
  });
});
