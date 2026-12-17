import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ProblemCodes } from '@msm/core';
import { ExportProblemCodes } from '@msm/exporters';
import type { Problem } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  bedrockPlainProblemsLoaded,
  PLAIN_PROBLEMS,
  plainProblem,
} from '../../src/renderer/src/session/plain-problems';
import {
  BEDROCK_PLAIN_PROBLEMS,
  BEDROCK_REASON_WORDS,
  bedrockLeftOutWords,
} from '../../src/renderer/src/session/plain-problems-bedrock';

const BEDROCK_CODES = Object.values(ExportProblemCodes).filter((code) =>
  code.startsWith('bedrock.'),
);

/** A mod made for Bedrock's own codes (ADR 0160 D3, B1436): their messages are the sentence. */
const PROJECT_CODES = [ProblemCodes.bedrockLeftOut, ProblemCodes.bedrockIdentifier];

/** The closed list of reasons, read from the plugin API's union so a new member needs words. */
function reasonsOfApi(): string[] {
  const source = readFileSync(
    resolve(__dirname, '../../../packages/plugin-api/src/bedrock.ts'),
    'utf8',
  );
  const union = /export type BedrockLeftOutReason =([^;]+);/.exec(source)?.[1] ?? '';
  return [...union.matchAll(/'([a-z-]+)'/g)].map((match) => match[1] as string).sort();
}

/** A plain sentence: a capital, an ending stop, no id, path or code. */
function expectPlain(text: string): void {
  expect(text).toMatch(/^[A-Z]/);
  expect(text).toMatch(/[.]$/);
  expect(text).not.toMatch(/[a-z0-9_]+:[a-z0-9_/]+/);
  expect(text).not.toMatch(/bedrock\.|\.json|\.mc(addon|pack)|\/|\$|_/);
}

describe('the Bedrock export in plain words', () => {
  it('words every bedrock.* problem code of the exporter, merged once the chunk loads', async () => {
    expect(BEDROCK_CODES.length).toBeGreaterThan(0);
    expect(Object.keys(BEDROCK_PLAIN_PROBLEMS).sort()).toEqual(
      [...BEDROCK_CODES, ...PROJECT_CODES].sort(),
    );
    await bedrockPlainProblemsLoaded;
    for (const code of BEDROCK_CODES) {
      const problem: Problem = {
        severity: 'warning',
        code,
        message: 'Two parts of the add-on write textures/terrain_texture.json; the first is kept.',
        elementId: 'demo:ruby_lamp' as NonNullable<Problem['elementId']>,
      };
      expect(PLAIN_PROBLEMS[code], code).toBeDefined();
      const words = plainProblem(problem, 'Ruby lamp');
      expect(words.known, code).toBe(true);
      expect(words.text).not.toContain('terrain_texture');
      expectPlain(words.text);
    }
    expect(
      plainProblem({ severity: 'info', code: 'bedrock.icon-unreadable', message: '' }, 'your mod')
        .text,
    ).toBe(
      "The pack picture of your mod could not be read, so both Bedrock packs show MCSuperMods' own icon.",
    );
  });

  it('words every reason of the plugin API, one sentence each', () => {
    const reasons = reasonsOfApi();
    expect(reasons.length).toBeGreaterThan(20);
    expect(Object.keys(BEDROCK_REASON_WORDS).sort()).toEqual(reasons);
    for (const words of Object.values(BEDROCK_REASON_WORDS)) {
      expectPlain(words);
      expect(words.split(/\. /).length).toBeLessThanOrEqual(2);
    }
  });

  it("keeps the lowering's own words and falls back to the reason's", () => {
    expect(bedrockLeftOutWords({ reason: 'too-large', words: 'It is 80 blocks tall.' })).toBe(
      'It is 80 blocks tall.',
    );
    expect(bedrockLeftOutWords({ reason: 'too-large', words: ' ' })).toBe(
      'It is bigger than Bedrock allows.',
    );
  });

  it("says a mod made for Bedrock's own lines by their message, a sentence already", async () => {
    await bedrockPlainProblemsLoaded;
    for (const code of PROJECT_CODES) {
      const message =
        'Ruby lamp: Bedrock leaves out its ageing. Bedrock has no setting that does this.';
      const words = plainProblem({ severity: 'warning', code, message }, 'Ruby lamp');
      expect(words).toEqual({ text: message, known: true });
    }
  });
});
