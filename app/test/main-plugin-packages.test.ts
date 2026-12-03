/**
 * Plugin packages (ADR 0137 D8, B843): what main refuses in a `.msmplugin`, and the catalogue
 * index's Ed25519 signature (S8's format; the fixture was signed with `openssl pkeyutl -sign
 * -rawin` by the B840 spike).
 */

import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type Zippable, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  isSafePackagePath,
  PluginPackageError,
  readPluginPackage,
  verifyIndexSignature,
} from '../src/main/platform/plugin-packages';
import { PLUGIN_PACKAGE_FILES_MAX } from '../src/shared/ipc-channels';

const text = (value: string) => new TextEncoder().encode(value);

const manifest = (overrides: Record<string, unknown> = {}) =>
  text(
    JSON.stringify({
      manifestVersion: 2,
      id: 'sample.tools',
      name: 'Tools',
      version: '1.0.0',
      apiVersion: '^1.31.0',
      main: 'main.js',
      schemas: [],
      capabilities: ['elementKinds'],
      permissions: ['project:read'],
      ...overrides,
    }),
  );

/** A package with the manifest, its bundle and whatever else is given. */
function pack(files: Zippable = {}, withManifest = true): Uint8Array {
  return zipSync({
    ...(withManifest ? { 'msm-plugin.json': manifest() } : {}),
    'main.js': text('defineMsmPlugin({});'),
    ...files,
  });
}

const refused = (bytes: Uint8Array, message: RegExp) => {
  expect(() => readPluginPackage(bytes)).toThrow(PluginPackageError);
  expect(() => readPluginPackage(bytes)).toThrow(message);
};

/** Finds a central directory entry's offset by name. */
function centralOffset(bytes: Uint8Array, name: string): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const wanted = text(name);
  for (let offset = 0; offset + 46 < bytes.byteLength; offset += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) continue;
    const length = view.getUint16(offset + 28, true);
    const found = bytes.subarray(offset + 46, offset + 46 + length);
    if (found.length === wanted.length && found.every((byte, index) => byte === wanted[index]))
      return offset;
  }
  throw new Error(`no ${name}`);
}

describe('readPluginPackage', () => {
  it('reads a package and its hash', () => {
    const bytes = pack({ 'locales/de.json': text('{}') });
    const pkg = readPluginPackage(bytes);
    expect(pkg.manifest.id).toBe('sample.tools');
    expect([...pkg.files.keys()].sort()).toEqual(['locales/de.json', 'main.js', 'msm-plugin.json']);
    expect(pkg.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(pkg.packedBytes).toBe(bytes.byteLength);
  });

  it('refuses a path with ../', () => {
    refused(pack({ '../evil.js': text('x') }), /leave the plugin's folder/);
    refused(pack({ 'a/../../evil.js': text('x') }), /leave the plugin's folder/);
  });

  it.each(['/etc/passwd', 'C:/x.js', 'a\\..\\x.js', 'con.txt', 'a./b.js', 'a /b.js', 'a//b.js'])(
    'refuses the path %s',
    (name) => {
      refused(pack({ [name]: text('x') }), /leave the plugin's folder|cannot hold/);
    },
  );

  it('refuses a symbolic link', () => {
    const link = (0o120777 << 16) >>> 0;
    refused(
      pack({ 'link.js': [text('/etc/passwd'), { os: 3, attrs: link }] }),
      /link or a special file/,
    );
  });

  it('refuses a file over the unpacked limit', () => {
    const big = new Uint8Array(61 * 1024 * 1024);
    refused(pack({ 'big.bin': big }), /unpacks to .* bytes; the most is/);
  });

  it('refuses a package over the packed limit', () => {
    refused(new Uint8Array(21 * 1024 * 1024), /the most is/);
  });

  it('refuses a missing manifest', () => {
    refused(pack({}, false), /no msm-plugin\.json at its top level/);
    refused(pack({ 'inner/msm-plugin.json': manifest() }, false), /no msm-plugin\.json/);
  });

  it('refuses a manifest that names a missing file', () => {
    refused(
      zipSync({ 'msm-plugin.json': manifest({ main: 'dist/main.js' }) }),
      /names dist\/main\.js, which the package lacks/,
    );
  });

  it('refuses a manifest main refuses', () => {
    refused(pack({ 'msm-plugin.json': manifest({ id: 'msm.tools' }) }), /msm-plugin\.json \/id/);
  });

  it('refuses names that differ only in case, and a file under a file', () => {
    refused(pack({ 'Main.JS': text('x') }), /twice/);
    refused(pack({ 'main.js/inner.js': text('x') }), /twice/);
  });

  it('refuses more files than the limit', () => {
    const files: Zippable = {};
    for (let index = 0; index < PLUGIN_PACKAGE_FILES_MAX; index += 1)
      files[`f/${index}`] = text('');
    refused(pack(files), /holds 200[0-9] files/);
  });

  it('refuses an entry that unpacks to more than it says (a zip bomb)', () => {
    const bytes = pack({ 'bomb.bin': [new Uint8Array(1024 * 1024), { level: 9 }] });
    const view = new DataView(bytes.buffer);
    view.setUint32(centralOffset(bytes, 'bomb.bin') + 24, 1024, true);
    refused(bytes, /damaged or larger than it says/);
  });

  it('refuses a wrong check sum', () => {
    const bytes = pack({ 'data.bin': [text('hello hello hello'), { level: 0 }] });
    const view = new DataView(bytes.buffer);
    const offset = centralOffset(bytes, 'data.bin') + 16;
    view.setUint32(offset, view.getUint32(offset, true) ^ 1, true);
    refused(bytes, /check sum/);
  });

  it('refuses an entry locked with a password', () => {
    const bytes = pack({ 'secret.bin': text('x') });
    const view = new DataView(bytes.buffer);
    const offset = centralOffset(bytes, 'secret.bin') + 8;
    view.setUint16(offset, view.getUint16(offset, true) | 1, true);
    refused(bytes, /password/);
  });

  it('refuses what is not a zip', () => {
    refused(text('just text, not a zip at all'), /not a zip/);
  });
});

describe('isSafePackagePath', () => {
  it.each(['main.js', 'locales/de.json', 'a/b/c.png', 'folder/'])('allows %s', (path) => {
    expect(isSafePackagePath(path)).toBe(true);
  });
  it.each(['', '/', '../a', 'a/./b', 'a:b', 'nul', 'COM1.txt', 'a\u0000b', 'a"b'])(
    'refuses %j',
    (path) => {
      expect(isSafePackagePath(path)).toBe(false);
    },
  );
});

describe('verifyIndexSignature', () => {
  const fixture = (name: string) =>
    readFileSync(new URL(`./fixtures/plugin-signature/${name}`, import.meta.url));
  const index = fixture('index.json');
  const signature = fixture('index.json.sig').toString('utf8');
  const publicKey = (() => {
    const pem = fixture('signing.pub.pem').toString('utf8');
    const der = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64');
    return new Uint8Array(der.subarray(der.byteLength - 32));
  })();

  it('accepts the signature openssl made (88 characters of base64)', () => {
    expect(signature.trim()).toHaveLength(88);
    expect(verifyIndexSignature(index, signature, publicKey)).toBe(true);
  });

  it('refuses a changed byte, another key and a damaged signature', () => {
    const changed = Buffer.concat([index, Buffer.from(' ')]);
    expect(verifyIndexSignature(changed, signature, publicKey)).toBe(false);
    const other = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }).x ?? '';
    expect(verifyIndexSignature(index, signature, Buffer.from(other, 'base64url'))).toBe(false);
    expect(verifyIndexSignature(index, `A${signature.trim().slice(1)}`, publicKey)).toBe(false);
    expect(verifyIndexSignature(index, 'not base64!', publicKey)).toBe(false);
    expect(verifyIndexSignature(index, signature, publicKey.subarray(1))).toBe(false);
  });

  it('accepts a signature made here', () => {
    const pair = generateKeyPairSync('ed25519');
    const raw = Buffer.from(pair.publicKey.export({ format: 'jwk' }).x ?? '', 'base64url');
    const made = sign(null, index, pair.privateKey).toString('base64');
    expect(verifyIndexSignature(index, `${made}\n`, raw)).toBe(true);
  });
});
