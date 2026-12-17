/**
 * The prompt's truth test for Bedrock projects (ADR 0160 D9; B1443; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.neoforge.test.ts`. The line's quoted labels are the ones listed here (written
 * into the prompt as text, since the prompt is in the window's first paint and a constant there
 * costs bytes), each equal to what the app shows (the edition question's constant, the Studios'
 * section, the toolbar's door); its claims hold in the code: the id rule is every Bedrock
 * version's own (`BedrockIdentifierFacts.pattern`), `msm:bedrock_extras` is a built-in kind,
 * `bedrock_check` is a read-only tool whose lines carry `at` (ADR 0160 D9's per field), and no tool
 * tests in Bedrock. Each check returns what it finds false, so the mutation cases prove that it
 * bites.
 */

import { systemPrompt, TOOL_CATALOGUE } from '@msm/ai';
import type { BedrockIdentifierFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { labelInSource, readRepoFile, truthSources } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The labels the line quotes. */
const EDITION_LABELS = Object.freeze({
  question: 'Which Minecraft is it for?',
  bedrockOnly: 'Bedrock only',
  test: 'Test in Bedrock',
} as const);

/** The files the labels are shown by. */
const FILES = Object.freeze({
  question: `${RENDERER}/components/wizard/edition-choice.ts`,
  bedrockOnly: `${RENDERER}/studios/bedrock/BedrockOnlySection.tsx`,
  test: `${RENDERER}/components/bedrock-test/test-in-bedrock-words.ts`,
});

/** The tool's own code, whose lines carry the field. */
const TOOL_FILE = `${RENDERER}/ai/bedrock-check-tool.ts`;

type LabelKey = keyof typeof EDITION_LABELS;

/** The kind whose elements the line's "Bedrock only" section adds. */
const EXTRAS_KIND = 'msm:bedrock_extras';

/** The tool the line names. */
const TOOL = 'bedrock_check';

/** Ids the line says Bedrock takes, and ids it says Bedrock does not. */
const TAKEN = ['ruby_block', 'a0_b9'];
const REFUSED = ['Ruby', 'ruby-block', 'ruby.block', 'ruby/block'];

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${EDITION_LABELS.question}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** The edition question as `edition-choice.ts` declares it (`EDITION_QUESTION`). */
function questionOf(source: string): string {
  return /export const EDITION_QUESTION = '([^']+)';/.exec(source)?.[1] ?? '(none)';
}

/** Every quoted label is a constant, and each constant is what the app shows. */
function checkLabels(line: string, files: Readonly<Record<LabelKey, string>>): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(EDITION_LABELS));
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(EDITION_LABELS) as [LabelKey, string][]) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
    const shown =
      key === 'question' ? questionOf(files.question) === label : labelInSource(files[key], label);
    if (!shown) problems.push(`"${label}" is not shown by ${FILES[key]}`);
  }
  return problems;
}

/** The line's claims against the code: the id rule, the kind, the tool and who tests. */
function checkClaims(
  line: string,
  identifiers: readonly BedrockIdentifierFacts[],
  kinds: readonly string[],
  catalogue: readonly { name: string; group: string }[],
  toolSource: string,
): string[] {
  const problems: string[] = [];
  if (identifiers.length === 0) problems.push('no version has Bedrock add-on facts');
  if (line.includes('ids take a-z, 0-9, _')) {
    for (const facts of identifiers) {
      const rule = new RegExp(`^(?:${facts.pattern})$`);
      for (const id of TAKEN) if (!rule.test(id)) problems.push(`Bedrock refuses the id ${id}`);
      for (const id of REFUSED) if (rule.test(id)) problems.push(`Bedrock takes the id ${id}`);
    }
  } else problems.push('the line does not say which ids Bedrock takes');
  // "Bedrock only" adds components: the section edits that kind's elements.
  if (
    line.includes(`"${EDITION_LABELS.bedrockOnly}" adds components`) &&
    !kinds.includes(EXTRAS_KIND)
  )
    problems.push(`${EXTRAS_KIND} is not a built-in kind`);
  const tool = catalogue.find((entry) => entry.name === TOOL);
  if (tool === undefined) problems.push(`${TOOL} is not a tool of the catalogue`);
  else {
    if (tool.group !== 'read') problems.push(`${TOOL} is not read-only`);
    if (!toolSource.includes('at: line.at')) problems.push(`${TOOL}'s lines do not carry at`);
  }
  if (!line.includes(`"${EDITION_LABELS.test}" is the user's`))
    problems.push('the line does not say who tests in Bedrock');
  for (const entry of catalogue) {
    if (/test_in|bedrock_dev|reload/i.test(entry.name))
      problems.push(`${entry.name} looks like a tool that tests in Bedrock`);
  }
  return problems;
}

describe('the Bedrock projects words against the code (B1443)', () => {
  const line = lineOf(systemPrompt());
  const files: Record<LabelKey, string> = {
    question: readRepoFile(FILES.question),
    bedrockOnly: readRepoFile(FILES.bedrockOnly),
    test: readRepoFile(FILES.test),
  };
  const catalogue = TOOL_CATALOGUE.map((tool) => ({ name: tool.name, group: tool.group }));
  const toolSource = readRepoFile(TOOL_FILE);
  let identifiers: BedrockIdentifierFacts[] = [];
  let kinds: readonly string[] = [];

  beforeAll(async () => {
    const targets = builtInTargets
      .map(({ target }) => target)
      .filter((target) => target.loadBedrockAddonFacts !== undefined);
    identifiers = await Promise.all(
      targets.map(async (target) => (await target.loadBedrockAddonFacts?.())?.identifiers),
    ).then((all) => all.filter((facts): facts is BedrockIdentifierFacts => facts !== undefined));
    kinds = truthSources().kinds;
  });

  it('quotes the question, the Studios’ section and the door as the app shows them', () => {
    expect(checkLabels(line, files)).toEqual([]);
  });

  it('says only what the code holds', () => {
    expect(checkClaims(line, identifiers, kinds, catalogue, toolSource)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a label the app does not show', () => {
      expect(
        checkLabels(line, {
          ...files,
          question: files.question.replace("QUESTION = 'Which", "QUESTION = 'Whose"),
        }),
      ).toEqual([`"${EDITION_LABELS.question}" is not shown by ${FILES.question}`]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Play on Bedrock"`, files)).toEqual([
        'the line quotes "Play on Bedrock", which no constant lists',
      ]);
    });

    it('an id rule Bedrock does not keep', () => {
      const loose = identifiers.map((facts) => ({ ...facts, pattern: '[a-z0-9_./-]+' }));
      expect(checkClaims(line, loose, kinds, catalogue, toolSource)).toContain(
        'Bedrock takes the id ruby-block',
      );
    });

    it('a kind that is not built in, a tool that writes or tests', () => {
      expect(
        checkClaims(
          line,
          identifiers,
          kinds.filter((kind) => kind !== EXTRAS_KIND),
          [
            ...catalogue.map((tool) => (tool.name === TOOL ? { ...tool, group: 'write' } : tool)),
            { name: 'test_in_bedrock', group: 'write' },
          ],
          toolSource.replace('at: line.at', 'at: undefined'),
        ),
      ).toEqual([
        `${EXTRAS_KIND} is not a built-in kind`,
        `${TOOL} is not read-only`,
        `${TOOL}'s lines do not carry at`,
        'test_in_bedrock looks like a tool that tests in Bedrock',
      ]);
    });
  });
});
