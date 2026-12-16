/**
 * The prompt's truth test for NeoForge mods (ADR 0159 D6, D10; B1418; ADR 0125 D7): a sibling of
 * `ai-prompt-truth.bring-in-more.test.ts`. The line's quoted labels are constants of
 * `LOADER_LABELS` (or the app map's export label), each equal to what the app shows (the loader
 * question's constant, the Play menu's other loader, the File menu's and the palette's export); its
 * claims hold in the code: no built-in kind leaves anything out of a NeoForge jar
 * (`neoforgeLeftOut`), and the Java project's generator knows no NeoForge. Each check returns what
 * it finds false, so the mutation cases prove that it bites.
 */

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { APP_MAP_LABELS, LOADER_LABELS, systemPrompt } from '@msm/ai';
import { describe, expect, it } from 'vitest';
import { readRepoFile } from './ai-prompt-truth-sources';

/** The repository's root folder. */
const ROOT = join(import.meta.dirname, '..', '..');

const RENDERER = 'app/src/renderer/src';

/** The loader question as `loader-choice.ts` declares it (`LOADER_QUESTION`). */
function questionOf(source: string): string {
  return /export const LOADER_QUESTION = '([^']+)';/.exec(source)?.[1] ?? '(none)';
}

/** What the Play menu's other loader says for NeoForge (`PLAY_CONTROL_LABELS.playOn`). */
function playOnOf(source: string): string {
  const match = /`(Play on )\$\{loader === 'neoforge' \? '([^']+)'/.exec(source);
  return match === null ? '(none)' : `${match[1]}${match[2]}`;
}

/** The line of the topic. */
function lineOf(text: string): string {
  const head = `- "${LOADER_LABELS.question}"`;
  const line = text.split('\n').find((candidate) => candidate.startsWith(head));
  if (line === undefined) throw new Error(`No line starts with ${JSON.stringify(head)}.`);
  return line;
}

/** What the app shows for each label the line quotes. */
interface Shown {
  readonly question: string;
  readonly playOn: string;
  readonly menu: string;
  readonly palette: string;
}

/** Every quoted label is a constant, and each constant is what the app shows. */
function checkLabels(line: string, shown: Shown): string[] {
  const problems: string[] = [];
  const labels = new Set<string>([...Object.values(LOADER_LABELS), APP_MAP_LABELS.exportJar]);
  for (const match of line.matchAll(/"([^"]+)"/g)) {
    const label = match[1] as string;
    if (!labels.has(label)) problems.push(`the line quotes "${label}", which no constant lists`);
  }
  for (const label of labels) {
    if (!line.includes(`"${label}"`)) problems.push(`the line does not quote "${label}"`);
  }
  if (shown.question !== LOADER_LABELS.question)
    problems.push(`the loader question is "${shown.question}"`);
  if (shown.playOn !== LOADER_LABELS.playOn) problems.push(`the Play menu says "${shown.playOn}"`);
  if (!shown.menu.includes(`label: '${APP_MAP_LABELS.exportJar}'`))
    problems.push(`the File menu does not show "${APP_MAP_LABELS.exportJar}"`);
  if (!shown.palette.includes(`title: '${APP_MAP_LABELS.exportJar}'`))
    problems.push(`the palette does not show "${APP_MAP_LABELS.exportJar}"`);
  return problems;
}

/** The TypeScript sources under a folder of the repository. */
function sourcesUnder(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name)) out.push(path);
    }
  };
  walk(join(ROOT, folder));
  return out;
}

/** The line's claims against the code: nothing left out of a NeoForge jar, the Java project Fabric's. */
function checkClaims(
  line: string,
  plugins: readonly string[],
  javaProject: readonly string[],
): string[] {
  const problems: string[] = [];
  if (
    line.includes('carries all a Fabric mod jar does') &&
    plugins.some((s) => /neoforgeLeftOut/.test(s))
  )
    problems.push('a built-in kind leaves something out of a NeoForge jar');
  if (line.includes('Java project is Fabric only') && javaProject.some((s) => /neoforge/i.test(s)))
    problems.push('the Java project generator knows NeoForge');
  return problems;
}

describe('the NeoForge words against the code (B1418)', () => {
  const line = lineOf(systemPrompt());
  const shown: Shown = {
    question: questionOf(readRepoFile(`${RENDERER}/components/wizard/loader-choice.ts`)),
    playOn: playOnOf(readRepoFile(`${RENDERER}/store/play-store.ts`)),
    menu: readRepoFile('app/src/main/menu.ts'),
    palette: readRepoFile(`${RENDERER}/commands/built-in-commands.ts`),
  };
  const plugins = readdirSync(join(ROOT, 'packages', 'plugins')).flatMap((plugin) => {
    const src = join('packages', 'plugins', plugin, 'src');
    try {
      return sourcesUnder(src).map((path) => readRepoFile(path.slice(ROOT.length + 1)));
    } catch {
      return [];
    }
  });
  const javaProject = sourcesUnder(join('packages', 'targets', 'java-project', 'src')).map((path) =>
    readRepoFile(path.slice(ROOT.length + 1)),
  );

  it('quotes the loader question, Play on NeoForge and the export as the app shows them', () => {
    expect(checkLabels(line, shown)).toEqual([]);
  });

  it('says only what the code holds', () => {
    expect(checkClaims(line, plugins, javaProject)).toEqual([]);
  });

  describe('mutations bite', () => {
    it('a label the app does not show', () => {
      expect(checkLabels(line, { ...shown, playOn: 'Play with NeoForge' })).toEqual([
        'the Play menu says "Play with NeoForge"',
      ]);
    });

    it('a quoted label no constant lists', () => {
      expect(checkLabels(`${line} "Export NeoForge jar…"`, shown)).toEqual([
        'the line quotes "Export NeoForge jar…", which no constant lists',
      ]);
    });

    it('a kind left out of a NeoForge jar, and a NeoForge Java project', () => {
      expect(checkClaims(line, ['neoforgeLeftOut: "no"'], ["const loader = 'neoforge';"])).toEqual([
        'a built-in kind leaves something out of a NeoForge jar',
        'the Java project generator knows NeoForge',
      ]);
    });
  });
});
