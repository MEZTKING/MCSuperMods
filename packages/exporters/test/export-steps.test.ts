/**
 * Export steps (ADR 0137 D2 `exportSteps`, B855): run between the merge and the validation
 * gate; a step adds files and problems and replaces only files its own kinds made, else it is
 * left out whole; everything still passes the gate.
 */

import { utf8 } from '@msm/core';
import type { Problem } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  createMemorySink,
  ExportProblemCodes,
  type ExportRequest,
  type ExportStep,
  runExport,
  vanillaPacksExporter,
} from '../src/index';
import { element, fakeAsset, indexesFor, meta, project, testRegistry } from './helpers';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
const { target } = bundle;
const models = target.folders.resource.model;
const lang = target.folders.resource.lang;
const codes = (problems: readonly Problem[]) => problems.map((problem) => problem.code);
const errors = (problems: readonly Problem[]) =>
  problems.filter((problem) => problem.severity === 'error');
const text = (bytes: Uint8Array | undefined) => utf8.decode(bytes as Uint8Array);

const modelPath = `assets/ruby/${models}/block/ruby.json`;
const langPath = `assets/ruby/${lang}/en_us.json`;

/** A model (`test:model`) and a lang file (`test:lang`), each made by its own kind. */
const twoKinds = project([
  element('test:model', 'ruby:block/ruby', {
    parent: 'minecraft:block/cube_all',
    textures: { all: 'ruby:block/ruby' },
  }),
  element('test:lang', 'ruby:en_us', { 'block.ruby.ruby': 'Ruby' }),
]);

async function request(steps: readonly ExportStep[]) {
  const { schemaIndex, registries } = await indexesFor(bundle);
  const sink = createMemorySink();
  const req: ExportRequest = {
    project: twoKinds,
    registry: testRegistry(),
    target,
    schemaIndex,
    registries,
    exporter: vanillaPacksExporter,
    readAsset: fakeAsset,
    meta,
    sink,
    steps,
  };
  return { req, sink };
}

function step(kinds: readonly string[], run: ExportStep['run']): ExportStep {
  return { name: 'Lang helper', kinds, run };
}

describe('runExport: export steps (B855)', () => {
  it('hands a step every packaged file and only its own kinds’ paths, and applies its changes', async () => {
    const seen: { files: string[]; own: string[] }[] = [];
    const { req, sink } = await request([
      step(['test:lang'], async ({ files, ownFiles }) => {
        seen.push({ files: files.map((file) => file.path), own: [...ownFiles] });
        return {
          replace: [
            { path: langPath, layer: 'resourcepack', contents: { 'block.ruby.ruby': 'Rubin' } },
          ],
          add: [
            {
              path: 'assets/ruby/credits.json',
              layer: 'resourcepack',
              contents: { by: 'Lang helper' },
            },
          ],
          problems: [{ severity: 'info', code: 'lang.helper', message: 'Lang helper: done.' }],
        };
      }),
    ]);
    const report = await runExport(req);
    expect(errors(report.problems)).toEqual([]);
    expect(seen).toEqual([{ files: [langPath, modelPath], own: [langPath] }]);
    expect(JSON.parse(text(sink.files().get(langPath)))).toEqual({ 'block.ruby.ruby': 'Rubin' });
    expect(JSON.parse(text(sink.files().get('assets/ruby/credits.json')))).toEqual({
      by: 'Lang helper',
    });
    expect(codes(report.problems)).toContain('lang.helper');
  });

  it('cannot alter a vanilla pack file of another kind: the step is left out whole', async () => {
    const { req, sink } = await request([
      step(['test:lang'], async () => ({
        add: [{ path: 'assets/ruby/extra.json', layer: 'resourcepack', contents: {} }],
        replace: [
          { path: langPath, layer: 'resourcepack', contents: { 'block.ruby.ruby': 'Rubin' } },
          { path: modelPath, layer: 'resourcepack', contents: { parent: 'minecraft:block/dirt' } },
        ],
      })),
    ]);
    const report = await runExport(req);
    expect(report.ok).toBe(true);
    const refused = report.problems.find(
      (problem) => problem.code === ExportProblemCodes.stepRefused,
    );
    expect(refused?.severity).toBe('warning');
    expect(refused?.message).toContain('Lang helper');
    expect(refused?.message).toContain(modelPath);
    expect(refused?.message).toContain('test:model made it');
    // Nothing of the step: not the other kind's file, not its own, not its new file.
    expect(JSON.parse(text(sink.files().get(modelPath))).parent).toBe('minecraft:block/cube_all');
    expect(JSON.parse(text(sink.files().get(langPath)))).toEqual({ 'block.ruby.ruby': 'Ruby' });
    expect(sink.files().has('assets/ruby/extra.json')).toBe(false);
  });

  it('refuses a step that adds a file over one already there, or at an unsafe path', async () => {
    for (const path of [modelPath, '../outside.json']) {
      const { req, sink } = await request([
        step(['test:lang'], async () => ({
          add: [{ path, layer: 'resourcepack', contents: {} }],
        })),
      ]);
      const report = await runExport(req);
      expect(codes(report.problems)).toContain(ExportProblemCodes.stepRefused);
      expect(JSON.parse(text(sink.files().get(modelPath))).parent).toBe('minecraft:block/cube_all');
    }
  });

  it('a step’s bad file is caught by the gate: a replaced file keeps its schema', async () => {
    const { req, sink } = await request([
      step(['test:lang'], async () => ({
        // A lang file maps keys to strings; the plugin drops the schema, the host keeps it.
        replace: [{ path: langPath, layer: 'resourcepack', contents: { 'block.ruby.ruby': 3 } }],
      })),
    ]);
    const report = await runExport(req);
    expect(report.ok).toBe(false);
    expect(errors(report.problems).map((problem) => problem.file)).toContain(langPath);
    expect(sink.files().size).toBe(0);
  });

  it('a step’s added file that is not JSON, or not a function, is caught by the gate', async () => {
    const { req } = await request([
      step([], async () => ({
        add: [
          { path: 'assets/ruby/broken.json', layer: 'resourcepack', contents: utf8.encode('{') },
        ],
      })),
    ]);
    const report = await runExport(req);
    expect(report.ok).toBe(false);
    expect(errors(report.problems)).toEqual([
      expect.objectContaining({
        code: ExportProblemCodes.invalidJson,
        file: 'assets/ruby/broken.json',
      }),
    ]);

    const checked: string[] = [];
    const { req: data } = await request([
      step([], async () => ({
        add: [
          {
            path: 'data/ruby/function/hi.mcfunction',
            layer: 'datapack',
            contents: utf8.encode('say hi\n'),
          },
        ],
      })),
    ]);
    const report2 = await runExport({
      ...data,
      exporter: { ...vanillaPacksExporter, layers: ['resourcepack', 'datapack'] },
      validateText: async (file) => {
        checked.push(`${file.language} ${file.path}`);
        return [{ severity: 'error', code: 'mcfunction.bad', message: 'Bad.' }];
      },
    });
    expect(checked).toEqual(['mcfunction data/ruby/function/hi.mcfunction']);
    expect(report2.ok).toBe(false);
  });

  it('an error a step reports blocks the export; a step that throws is left out', async () => {
    const { req } = await request([
      step(['test:lang'], async () => {
        throw new Error('did not answer within 30000 ms.');
      }),
      step(['test:lang'], async () => ({
        problems: [{ severity: 'error', code: 'lang.missing', message: 'Lang helper: missing.' }],
      })),
    ]);
    const report = await runExport(req);
    expect(report.ok).toBe(false);
    expect(codes(report.problems)).toContain(ExportProblemCodes.stepFailed);
    expect(codes(report.problems)).toContain('lang.missing');
  });

  it('leaves out a step’s files of layers the exporter does not package, with the count', async () => {
    const { req, sink } = await request([
      step([], async () => ({
        add: [{ path: 'data/ruby/thing.json', layer: 'datapack', contents: {} }],
      })),
    ]);
    const report = await runExport(req);
    expect(report.ok).toBe(true);
    expect(sink.files().has('data/ruby/thing.json')).toBe(false);
    expect(report.problems.filter((problem) => problem.code === 'export.layer-skipped')).toEqual([
      expect.objectContaining({ message: expect.stringContaining('1 datapack file(s)') }),
    ]);
  });
});
