/**
 * MSM's Bedrock sample (`fixtures/sample-bedrock-addon`, ADR 0155 D14): the committed project
 * read as the app opens it, exported on a target with the real exporter and the real structure
 * writer, checked, and compared with the goldens `@msm/exporters` keeps in `addon/<target id>/`
 * (every file but the `.mcstructure` files, which the goldens hold as jobs: the exporter's test
 * cannot reach `@msm/interop`'s writer). A difference means the tool's gatherer and the
 * exporter's test no longer agree, or the goldens are stale.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem, loadProject } from '@msm/core';
import { build } from '@msm/exporters/bedrock-addon';
import { readFolder } from '../check-project/files.ts';
import type { Finding } from './checks.ts';
import { gather, kindRegistry, type ProjectContent, targetAddon } from './gather.ts';
import { type ExportCheck, exportAndCheck } from './run.ts';

/** The sample's folder. */
export const SAMPLE_FOLDER = fileURLToPath(
  new URL('../../fixtures/sample-bedrock-addon/', import.meta.url),
);

/** The description the sample's golden test gives the exporter. */
const SAMPLE_DESCRIPTION = "MSM's own sample of everything an add-on carries.";
/** MSM's version as the sample's goldens name it. */
const SAMPLE_MSM_VERSION = '1.5.32';

/** Reads a project folder as the app opens it: its elements and its assets. */
export async function readProject(folder: string, description = ''): Promise<ProjectContent> {
  const files = (await readFolder(folder)).filter(
    (file) =>
      file.path === 'msm.project.json' ||
      file.path.startsWith('content/') ||
      file.path.startsWith('assets/'),
  );
  const fs = createMemoryFileSystem(
    Object.fromEntries(files.map((file) => [file.path, file.bytes])),
  );
  const { project, problems } = await loadProject(fs, kindRegistry());
  const errors = problems.filter((problem) => problem.severity === 'error');
  if (errors.length > 0) {
    throw new Error(
      `${folder} does not open: ${errors.map((problem) => problem.message).join('; ')}`,
    );
  }
  return {
    name: project.name,
    description,
    elements: project.namespaces.flatMap((namespace) => namespace.elements),
    assets: files
      .filter((file) => file.path.startsWith('assets/'))
      .map((file) => ({ path: file.path, bytes: file.bytes })),
  };
}

/** The sample checked on one target. */
export interface SampleCheck extends ExportCheck {
  /** The files that differ from the goldens, by path. */
  differences: string[];
}

/** Exports the sample on a target, checks it and compares it with the goldens. */
export async function checkSample(targetId: string): Promise<SampleCheck> {
  const project = await readProject(SAMPLE_FOLDER, SAMPLE_DESCRIPTION);
  const check = await exportAndCheck(project, targetId, { msmVersion: SAMPLE_MSM_VERSION });
  const addon = await targetAddon(targetId);
  const folders = build(
    (await gather(project, addon, { output: 'folders', msmVersion: SAMPLE_MSM_VERSION })).input,
  );
  const goldenRoot = `${SAMPLE_FOLDER}addon/${targetId}/`;
  const golden = (await readFolder(goldenRoot)).filter(
    (file) => file.path !== 'structure-jobs.json',
  );
  const made = folders.files.filter(
    (file) => !file.path.endsWith(addon.facts.paths.extensions.structure),
  );
  const differences: string[] = [];
  const stored = new Map(golden.map((file) => [file.path, file.bytes]));
  for (const file of made) {
    const before = stored.get(file.path);
    if (before === undefined || Buffer.compare(before, file.bytes) !== 0)
      differences.push(file.path);
    stored.delete(file.path);
  }
  differences.push(...stored.keys());
  const findings: Finding[] = [
    ...check.findings,
    ...differences.sort().map(
      (path): Finding => ({
        check: 'determinism',
        path,
        message:
          'differs from the golden in fixtures/sample-bedrock-addon/addon (run the exporter test with UPDATE_GOLDENS=1)',
      }),
    ),
  ];
  return { ...check, findings, differences };
}
