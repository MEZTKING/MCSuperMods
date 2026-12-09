/**
 * B1113 spike (throwaway): Node-side numbers for CQ12 and CQ15, without Electron.
 *
 * Usage: node --expose-gc node-measure.mjs <work folder>/data
 *
 * - The plugin's own Sponge reader on the 500,000-block and the dense 48-cube files (time, heap).
 * - `@msm/core`'s `loadProject` and `saveProject` on the 221-piece project over Node's file system
 *   (the renderer does the same work over IPC; see the app numbers for that path).
 */

import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  ElementKindRegistry,
  loadProject,
  type ProjectFileSystem,
  registerPlugin,
  saveProject,
} from '@msm/core';
import structures from '@msm/plugin-structures';
import { readNbt, structureTemplateFromSchem } from './structures-internals.ts';

const data = process.argv[2];
if (data === undefined) throw new Error('Usage: node-measure.mjs <data folder>');
const gc = (globalThis as { gc?: () => void }).gc ?? (() => {});

function heapMb(): number {
  return Math.round(process.memoryUsage().heapUsed / 1048576);
}

function nodeFs(root: string): ProjectFileSystem {
  return {
    readFile: async (path) => new Uint8Array(await readFile(join(root, path))),
    writeFile: async (path, bytes) => {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), bytes);
    },
    readDir: async (path) =>
      (await readdir(join(root, path), { withFileTypes: true })).map((entry) => ({
        name: entry.name,
        kind: entry.isDirectory() ? ('directory' as const) : ('file' as const),
      })),
    exists: async (path) => {
      try {
        await stat(join(root, path));
        return true;
      } catch {
        return false;
      }
    },
    mkdirp: async (path) => {
      await mkdir(join(root, path), { recursive: true });
    },
    remove: async (path) => {
      await rm(join(root, path), { recursive: true, force: true });
    },
  };
}

async function timeSchem(file: string): Promise<Record<string, number>> {
  gc();
  const before = heapMb();
  let peak = before;
  const timer = setInterval(() => {
    peak = Math.max(peak, heapMb());
  }, 5);
  const bytes = new Uint8Array(await readFile(join(data, file)));
  const t0 = performance.now();
  const { root } = readNbt(bytes);
  const t1 = performance.now();
  const result = structureTemplateFromSchem(root);
  const t2 = performance.now();
  peak = Math.max(peak, heapMb());
  clearInterval(timer);
  const json = JSON.stringify(result.data);
  return {
    fileBytes: bytes.length,
    readNbtMs: Math.round(t1 - t0),
    toTemplateMs: Math.round(t2 - t1),
    blocks: result.data.blocks.length,
    heapBeforeMb: before,
    heapAfterMb: heapMb(),
    heapPeakSampledMb: peak,
    resultJsonBytes: json.length,
  };
}

const out: Record<string, unknown> = {};
out.schem500k = await timeSchem('building-500k.schem');
out.schemDense48 = await timeSchem('dense-48.schem');

const registry = new ElementKindRegistry();
registerPlugin(registry, structures);
for (const project of ['project-500k', 'project-whole', 'project-dense']) {
  gc();
  const before = heapMb();
  const t0 = performance.now();
  const loaded = await loadProject(nodeFs(join(data, project)), registry);
  const t1 = performance.now();
  const loadedHeap = heapMb();
  const target = join(data, `${project}-saved`);
  await rm(target, { recursive: true, force: true });
  const t2 = performance.now();
  await saveProject(nodeFs(target), loaded.project, registry);
  const t3 = performance.now();
  await rm(target, { recursive: true, force: true });
  out[project] = {
    elements: loaded.project.namespaces.reduce((n, ns) => n + ns.elements.length, 0),
    problems: loaded.problems.length,
    loadMs: Math.round(t1 - t0),
    saveMs: Math.round(t3 - t2),
    heapForProjectMb: loadedHeap - before,
  };
}
console.log(JSON.stringify({ node: process.version, ...out }, null, 2));
