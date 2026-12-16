import { describe, expect, it } from 'vitest';
import {
  GAMETEST_ANNOTATION,
  gametestModuleForRun,
  ROTATION_DEFAULT,
  renameUtf8,
  storedZip,
  zipFiles,
} from './gametest-module.ts';

/** A stand-in class file: a header, a constant pool holding `names` as Utf8 entries, a tail. */
function classWith(...names: string[]): Uint8Array {
  const parts: number[] = [0xca, 0xfe, 0xba, 0xbe];
  for (const name of names) {
    const bytes = new TextEncoder().encode(name);
    parts.push(1, bytes.length >> 8, bytes.length & 0xff, ...bytes);
  }
  parts.push(0, 0, 7);
  return new Uint8Array(parts);
}

const text = (value: string) => new TextEncoder().encode(value);

describe('the GameTest module on an obfuscated game (B1383)', () => {
  it('renames the one Utf8 entry and leaves the rest of the class as it was', () => {
    const renamed = renameUtf8(classWith('rotation', 'field_11467'), ...ROTATION_DEFAULT);
    expect(renamed).toEqual(classWith('rotation', 'NONE'));
    expect(renameUtf8(classWith('rotation', 'NONE'), ...ROTATION_DEFAULT)).toBeUndefined();
    expect(() => renameUtf8(classWith('field_11467', 'field_11467'), ...ROTATION_DEFAULT)).toThrow(
      /more than once/,
    );
  });

  it('writes an unsigned copy with the default renamed, and keeps a module that already says NONE', () => {
    const manifest =
      'Manifest-Version: 1.0\r\nFabric-Loom-Remap: true\r\n\r\nName: a.class\r\nSHA-256-Digest: x\r\n\r\n';
    const jar = storedZip(
      new Map([
        ['META-INF/MANIFEST.MF', text(manifest)],
        ['META-INF/FABRIC.SF', text('signature')],
        ['META-INF/FABRIC.RSA', text('key')],
        [GAMETEST_ANNOTATION, classWith('rotation', 'field_11467')],
        ['fabric.mod.json', text('{}')],
      ]),
    );
    const copy = gametestModuleForRun(jar);
    expect(copy).toBeDefined();
    const files = zipFiles(copy as Uint8Array);
    expect([...files.keys()]).toEqual([
      'META-INF/MANIFEST.MF',
      GAMETEST_ANNOTATION,
      'fabric.mod.json',
    ]);
    expect(new TextDecoder().decode(files.get('META-INF/MANIFEST.MF'))).toBe(
      'Manifest-Version: 1.0\r\nFabric-Loom-Remap: true\r\n\r\n',
    );
    expect(files.get(GAMETEST_ANNOTATION)).toEqual(classWith('rotation', 'NONE'));

    const plain = storedZip(new Map([[GAMETEST_ANNOTATION, classWith('rotation', 'NONE')]]));
    expect(gametestModuleForRun(plain)).toBeUndefined();
  });
});
