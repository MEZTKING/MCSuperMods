import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FOLDER = join(import.meta.dirname, '..', '..', 'src', 'mesh');

describe('the mesher', () => {
  it('is plain computing: it imports its own package and the plugin API types, nothing else', () => {
    const files = readdirSync(FOLDER).filter((name) => name.endsWith('.ts'));
    expect(files.sort()).toEqual([
      'building.ts',
      'colours.ts',
      'families.ts',
      'index.ts',
      'piece.ts',
      'types.ts',
    ]);
    for (const file of files) {
      const source = readFileSync(join(FOLDER, file), 'utf8');
      for (const match of source.matchAll(/(import|export)\s+(type\s+)?[^;]*?from\s+'([^']+)'/g)) {
        const [, , typeOnly, from] = match;
        if (from === '@msm/plugin-api')
          expect([file, from, typeOnly?.trim()]).toEqual([file, from, 'type']);
        else expect([file, from?.startsWith('.')]).toEqual([file, true]);
      }
      expect([file, /\bimport\s*\(/.test(source)]).toEqual([file, false]);
      // No window, no drawing surface, no Node: the worker of main runs it, and so could a test.
      for (const word of ['document', 'window', 'WebGL', 'OffscreenCanvas', 'process', 'require']) {
        expect([
          file,
          word,
          new RegExp(`\\b${word}\\b(?!s)`).test(
            source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, ''),
          ),
        ]).toEqual([file, word, false]);
      }
    }
  });
});
