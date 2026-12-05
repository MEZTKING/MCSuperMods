/**
 * The prompt's truth test for the structures live views (Live views 4, B644; ADR 0125 D7, ADR
 * 0122): a sibling of `ai-prompt-truth.test.ts`. Every label the paragraph quotes is a constant's
 * and is in the source of the component that shows it; the piece limit is the view's own; the
 * limits 4L1 to 4L9 are said in plain words. Each check returns the facts it finds false, so the
 * cases at the end prove that it bites.
 */

import { STRUCTURES_PROMPT_LABELS, STRUCTURES_PROMPT_PIECE_LIMIT, systemPrompt } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { exportedLiteral, labelInSource, readRepoFile } from './ai-prompt-truth-sources';

const RENDERER = 'app/src/renderer/src';

/** The files the checks read, by a short name. */
const FILES = Object.freeze({
  assembly: `${RENDERER}/liveviews/structures/assembly/AssemblyView.tsx`,
  steps: `${RENDERER}/liveviews/structures/assembly/steps.ts`,
  seedBox: `${RENDERER}/liveviews/frame/SeedBox.tsx`,
  poolStudio: `${RENDERER}/studios/structures/TemplatePoolStudio.tsx`,
  structureStudio: `${RENDERER}/studios/structures/StructureStudio.tsx`,
  processors: `${RENDERER}/liveviews/structures/processors/ProcessorListView.tsx`,
  grounds: `${RENDERER}/tryit/grounds.ts`,
});

type FileKey = keyof typeof FILES;
type LabelKey = keyof typeof STRUCTURES_PROMPT_LABELS;

/** Where each quoted label is shown. */
const LABEL_FILES: Readonly<Record<LabelKey, FileKey>> = Object.freeze({
  assemble: 'assembly',
  seeAssembled: 'poolStudio',
  depth: 'assembly',
  seed: 'seedBox',
  newSeed: 'assembly',
  play: 'assembly',
  step: 'assembly',
  walkIn: 'assembly',
  buildings: 'grounds',
  worldgen: 'grounds',
  tryProcessors: 'structureStudio',
  swipe: 'processors',
  raise: 'assembly',
  building: 'steps',
});

type Files = Readonly<Record<FileKey, string>>;

function readFiles(): Files {
  return Object.fromEntries(
    Object.entries(FILES).map(([key, path]) => [key, readRepoFile(path)]),
  ) as Record<FileKey, string>;
}

/** The topic's paragraph. */
function topicText(text: string): string {
  const head = '- Live views of structures';
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No paragraph starts with ${JSON.stringify(head)}.`);
  return line;
}

/** Every quoted label is a constant's, and each is in the source of the component that shows it. */
function checkLabels(text: string, files: Files): string[] {
  const problems: string[] = [];
  const labels = new Set<string>(Object.values(STRUCTURES_PROMPT_LABELS));
  for (const match of text.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label))
      problems.push(`the paragraph quotes "${label}", which no constant lists`);
  }
  for (const [key, label] of Object.entries(STRUCTURES_PROMPT_LABELS) as [LabelKey, string][]) {
    const file = LABEL_FILES[key];
    if (!labelInSource(files[file], label)) {
      problems.push(`"${label}" is not shown by ${FILES[file]}`);
    }
  }
  const line = exportedLiteral(files.steps, 'BUILDING_LINE');
  if (line !== STRUCTURES_PROMPT_LABELS.building) {
    problems.push(`BUILDING_LINE is ${String(line)}, not the prompt's sentence`);
  }
  return problems;
}

/** The piece limit the paragraph names is the view's `DEFAULT_PIECE_LIMIT`. */
function checkLimit(text: string, files: Files): string[] {
  const problems: string[] = [];
  const limit = exportedLiteral(files.steps, 'DEFAULT_PIECE_LIMIT');
  if (limit !== STRUCTURES_PROMPT_PIECE_LIMIT) {
    problems.push(`DEFAULT_PIECE_LIMIT is ${String(limit)}, not ${STRUCTURES_PROMPT_PIECE_LIMIT}`);
  }
  if (!text.includes(`stops at ${STRUCTURES_PROMPT_PIECE_LIMIT} pieces`)) {
    problems.push('the paragraph does not name the piece limit');
  }
  return problems;
}

describe('the structures live views topic against the code (B644)', () => {
  const text = topicText(systemPrompt());
  const files = readFiles();

  it('quotes labels the components show, and the building sentence', () => {
    expect(checkLabels(text, files)).toEqual([]);
  });

  it("names the view's piece limit", () => {
    expect(checkLimit(text, files)).toEqual([]);
  });

  it('states the limits 4L1 to 4L9 in plain words', () => {
    for (const words of [
      STRUCTURES_PROMPT_LABELS.building,
      'only jigsaw structures assemble',
      "Minecraft's own pieces need the Minecraft folder set up",
      'some processors are only in the game',
      'the flat floor ignores terrain matching',
      "pieces grow by the parent jigsaw's placement priority",
      'containers stay empty, mobs left out',
    ]) {
      expect(text, words).toContain(words);
    }
  });
});

describe('the checks bite (B644)', () => {
  const text = topicText(systemPrompt());
  const files = readFiles();
  const withFile = (key: FileKey, change: (source: string) => string): Files => ({
    ...files,
    [key]: change(files[key]),
  });

  it('a label changed in a copy of a component', () => {
    const changed = withFile('poolStudio', (source) =>
      source.replace("'See it assembled'", "'Show the assembly'"),
    );
    expect(checkLabels(text, changed)).toEqual([
      `"See it assembled" is not shown by ${FILES.poolStudio}`,
    ]);
  });

  it('a quoted label no constant lists', () => {
    expect(checkLabels(`${text} "Build it"`, files)).toEqual([
      'the paragraph quotes "Build it", which no constant lists',
    ]);
  });

  it('a piece limit changed in the view', () => {
    const changed = withFile('steps', (source) =>
      source.replace('DEFAULT_PIECE_LIMIT = 500', 'DEFAULT_PIECE_LIMIT = 600'),
    );
    expect(checkLimit(text, changed)).toEqual([
      `DEFAULT_PIECE_LIMIT is 600, not ${STRUCTURES_PROMPT_PIECE_LIMIT}`,
    ]);
  });
});
