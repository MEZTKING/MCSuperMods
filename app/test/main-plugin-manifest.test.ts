/**
 * Main's manifest schema (`pluginManifestSchema`, versions 1 and 2) agrees with
 * `validateManifest` of `@msm/plugin-api` (ADR 0137 D4, D13; B843's seam): the same manifests
 * pass, and a passing one comes out the same.
 */
import { readFileSync } from 'node:fs';
import { validateManifest } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { pluginManifestSchema } from '../src/shared/ipc-contract';

const sample = JSON.parse(
  readFileSync(new URL('../../fixtures/sample-plugin/msm-plugin.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const v1 = (changes: Record<string, unknown> = {}): Record<string, unknown> => {
  const manifest: Record<string, unknown> = { ...sample, ...changes };
  for (const [key, value] of Object.entries(changes)) if (value === undefined) delete manifest[key];
  return manifest;
};

const v2 = (changes: Record<string, unknown> = {}): Record<string, unknown> =>
  v1({ manifestVersion: 2, apiVersion: '^1.31.0', ...changes });

const net = (...hosts: unknown[]) => ({ code: 'network', hosts });

const TABLE: [name: string, manifest: unknown][] = [
  ['the sample plugin', v1()],
  ['no optional fields', v1({ description: undefined, homepage: undefined, schemas: undefined })],
  ['not an object', []],
  ['an unknown field', v1({ colour: 'red' })],
  ['permissions in version 1', v1({ permissions: [] })],
  ['manifestVersion 3', v1({ manifestVersion: 3 })],
  ['the msm namespace', v1({ id: 'msm.greetings' })],
  ['an empty name', v1({ name: '   ' })],
  ['a version that is not semver', v1({ version: '1.0' })],
  ['an API range with spaces', v1({ apiVersion: ' >=1.0.0 <2.0.0 ' })],
  ['a main outside the folder', v1({ main: '../main.js' })],
  ['an app point in version 1', v1({ capabilities: ['commands'] })],
  ['a homepage over http', v1({ homepage: 'http://example.com' })],
  ['version 2, content only', v2()],
  [
    'version 2 with every field',
    v2({
      capabilities: ['elementKinds', 'commands', 'views', 'aiTools'],
      experimental: ['commands', 'views', 'aiTools'],
      permissions: ['project:read', 'ai:tools', net('api.example.com', 'cdn.example.com')],
      viewKit: 1,
      locales: ['locales/de.json', 'locales/pt-BR.json'],
      data: 'data/points.json',
    }),
  ],
  ['an unknown permission', v2({ permissions: ['camera'] })],
  ['a bare network', v2({ permissions: ['network'] })],
  ['network without hosts', v2({ permissions: [net()] })],
  ['a wildcard host', v2({ permissions: [net('*.example.com')] })],
  ['an address as a host', v2({ permissions: [net('127.0.0.1')] })],
  ['a host with a port', v2({ permissions: [net('example.com:443')] })],
  ['a host listed twice', v2({ permissions: [net('a.example.com', 'a.example.com')] })],
  [
    '21 hosts',
    v2({ permissions: [net(...Array.from({ length: 21 }, (_, i) => `h${i}.example.com`))] }),
  ],
  ['a permission listed twice', v2({ permissions: ['storage', 'storage'] })],
  [
    'an unknown field on network',
    v2({ permissions: [{ code: 'network', hosts: ['a.example.com'], port: 1 }] }),
  ],
  ['an experimental point not listed', v2({ capabilities: ['commands'] })],
  ['an unknown experimental point', v2({ experimental: ['everything'] })],
  ['aiTools without ai:tools', v2({ capabilities: ['aiTools'], experimental: ['aiTools'] })],
  [
    'exportSteps with game:hooks',
    v2({
      capabilities: ['exportSteps'],
      experimental: ['exportSteps'],
      permissions: ['game:hooks'],
    }),
  ],
  ['views without viewKit', v2({ capabilities: ['views'], experimental: ['views'] })],
  ['viewKit 2', v2({ viewKit: 2 })],
  ['viewKit 1.5', v2({ viewKit: 1.5 })],
  ['a locale outside locales/', v2({ locales: ['de.json'] })],
  ['a locale listed twice', v2({ locales: ['locales/de.json', 'locales/de.json'] })],
  ['a data file outside the folder', v2({ data: '../data.json' })],
];

describe('the manifest schema agrees with validateManifest', () => {
  it('has at least 30 cases', () => {
    expect(TABLE.length).toBeGreaterThanOrEqual(30);
  });

  it.each(TABLE)('%s', (_name, manifest) => {
    const zod = pluginManifestSchema.safeParse(manifest);
    const api = validateManifest(manifest);
    expect(zod.success).toBe(api.ok);
    if (zod.success && api.ok) expect(zod.data).toEqual(api.manifest);
  });
});
