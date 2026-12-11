/**
 * The `@msm/exporters/bedrock-addon` entry's skeleton (B1302): its own package entry, never reached
 * from `src/index.ts`, with stub parts that return nothing until their owner briefs fill them (the assembler,
 * B1303, is tested in `test/bedrock-addon/`).
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { BedrockAddonInput } from '../src/bedrock-addon/index';
import { translateFunction } from '../src/bedrock-addon/parts/commands/index';
import { buildPictures } from '../src/bedrock-addon/parts/pictures';
import { buildSounds } from '../src/bedrock-addon/parts/sounds';
import { buildStructures } from '../src/bedrock-addon/parts/structures';
import { buildWords } from '../src/bedrock-addon/parts/words';

const here = dirname(fileURLToPath(import.meta.url));

describe('the bedrock-addon entry (B1302)', () => {
  it('is its own package entry, never reached from src/index.ts (first paint)', () => {
    const source = readFileSync(join(here, '..', 'src', 'index.ts'), 'utf8');
    expect(source).not.toMatch(/bedrock-addon/);
    const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
    expect(pkg.exports['./bedrock-addon']).toEqual({
      types: './src/bedrock-addon/index.ts',
      default: './src/bedrock-addon/index.ts',
    });
  });

  it('has stub parts that return nothing yet', () => {
    const input = {} as BedrockAddonInput;
    expect(buildPictures(input)).toBeUndefined();
    expect(buildWords(input)).toBeUndefined();
    expect(buildSounds(input)).toBeUndefined();
    expect(buildStructures(input)).toBeUndefined();
    expect(translateFunction([], input)).toBeUndefined();
  });
});
