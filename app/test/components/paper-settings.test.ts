/**
 * A game's Paper settings (ADR 0134 D10; B785) in the app: the settings file
 * `msm/<ns>/paper/<game>.json` is the Paper plugin's alone, so a game with every Paper setting on
 * still reads "Plays without mods" in **What it is made of**, adds no "Blocks and items do not fit"
 * note to a vanilla pack export (`hasMsmOutput`) and never reaches Play and Reload's files
 * (`playOutputs`, the overlay's source).
 */
import type { Element, Project } from '@msm/core';
import type { Json, OutputFile } from '@msm/plugin-api';
import { gamesKinds } from '@msm/plugin-games';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { playOutputs } from '../../src/renderer/src/store/play-store';
import { hasMsmOutput } from '../../src/renderer/src/studios/export-state';
import { madeOf, madeOfWords } from '../../src/renderer/src/studios/games/game-sections/game-model';
import { LIFESTEAL } from './gamehub/round-support';

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

type JsonRecord = { [key: string]: Json };

/** The Lifesteal game with every Paper setting it can take on. */
function withPaper(elements: readonly Element[]): Element[] {
  return elements.map((one) => {
    if (one.kind !== 'msm:game') return one;
    const data = structuredClone(one.data) as JsonRecord;
    data.on_paper = { protect_blocks: true, no_death_screen: true, fresh_world: true };
    for (const mechanic of data.mechanics as JsonRecord[]) {
      if (mechanic.type === 'hearts') {
        mechanic.at_zero = 'kept_out';
        mechanic.kept_out_seconds = 600;
        mechanic.on_paper = { real_time_ban: true };
      }
    }
    return { ...one, data };
  });
}

const lower = (element: Element): OutputFile[] => {
  const kind = gamesKinds.find((one) => one.id === element.kind);
  return kind === undefined ? [] : (kind.lower(element, target) as OutputFile[]);
};

const project = (elements: readonly Element[]): Project =>
  ({
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements: [...elements], assets: [] }],
  }) as Project;

const madeOfFiles = (files: readonly OutputFile[]) =>
  files.map((file) => ({ path: file.path, layer: file.layer }));

describe('Paper settings in the app (ADR 0134 D10, B785)', () => {
  const plain = [...LIFESTEAL];
  const paper = withPaper(plain);
  const paperFiles = paper.flatMap(lower);

  it('lowers the game with its Paper settings file', () => {
    expect(paperFiles.filter((file) => file.path.includes('/paper/'))).toEqual([
      expect.objectContaining({ layer: 'msm', path: expect.stringMatching(/^msm\/demo\/paper\//) }),
    ]);
  });

  it('still plays without mods, with the same words', () => {
    const made = madeOf(madeOfFiles(paperFiles), 0);
    expect(made.withoutMods).toBe(true);
    expect(made.paths.some((path) => path.includes('/paper/'))).toBe(false);
    const off = withPaper(plain).map((one) =>
      one.kind === 'msm:game'
        ? { ...one, data: { ...(one.data as JsonRecord), on_paper: {} } }
        : one,
    );
    expect(madeOfWords(made)).toBe(madeOfWords(madeOf(madeOfFiles(off.flatMap(lower)), 0)));
    expect(madeOfWords(made)).toMatch(/^Plays without mods: /);
  });

  it('adds no msm content to a vanilla pack export', () => {
    expect(hasMsmOutput(project(paper), lower)).toBe(false);
    const withBlock = (element: Element): OutputFile[] =>
      element.kind === 'msm:game'
        ? [...lower(element), { path: 'msm/demo/block/lamp.json', layer: 'msm', contents: {} }]
        : lower(element);
    expect(hasMsmOutput(project(paper), withBlock)).toBe(true);
  });

  it('never sends the Paper file to Play and Reload', () => {
    const outputs = playOutputs(paperFiles, project(paper));
    expect(outputs.length).toBe(paperFiles.length - 1);
    expect(outputs.some((file) => file.path.includes('/paper/'))).toBe(false);
  });
});
