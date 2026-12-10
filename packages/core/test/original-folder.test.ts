/**
 * A project's `original/` folder (ADR 0151 D7: the copy of a brought-in file) and any other
 * folder that is not `content/` or `assets/` are left alone by load and save: never read,
 * moved or removed.
 */
import { describe, expect, it } from 'vitest';
import {
  createMemoryFileSystem,
  loadProject,
  type ProjectFileSystem,
  saveProject,
  utf8,
} from '../src/index';
import { testRegistry } from './helpers/kinds';
import { sampleProject } from './helpers/sample';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** MSM's own made-up bytes standing in for a brought-in file and its neighbours. */
const OTHER_FOLDERS: Record<string, Uint8Array> = {
  'original/made-up-pack.zip': new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0]),
  // A file in original/ that looks like a project file must not be taken for one.
  'original/unpacked/msm.project.json': utf8.encode('{ "not": "read" }'),
  'original/unpacked/content/alpha/thing/trap.json': utf8.encode('not json'),
  'notes/plans.txt': utf8.encode('Made-up notes beside the project.\n'),
};

/** Records every path the file system is asked about, read, written or removed. */
function recording(fs: ProjectFileSystem): { fs: ProjectFileSystem; touched: string[] } {
  const touched: string[] = [];
  const note = (path: string): void => {
    touched.push(path);
  };
  return {
    touched,
    fs: {
      readFile: (path) => {
        note(path);
        return fs.readFile(path);
      },
      writeFile: (path, data) => {
        note(path);
        return fs.writeFile(path, data);
      },
      readDir: (path) => {
        note(path);
        return fs.readDir(path);
      },
      exists: (path) => {
        note(path);
        return fs.exists(path);
      },
      mkdirp: (path) => {
        note(path);
        return fs.mkdirp(path);
      },
      remove: (path) => {
        note(path);
        return fs.remove(path);
      },
    },
  };
}

const isOther = (path: string): boolean =>
  path === 'original' ||
  path.startsWith('original/') ||
  path === 'notes' ||
  path.startsWith('notes/');

describe('the original/ folder and other folders', () => {
  it('load, save and load again without reading, moving or removing them', async () => {
    const registry = testRegistry();
    const memory = createMemoryFileSystem({
      ...OTHER_FOLDERS,
      'assets/alpha/textures/thing.png': PNG,
    });
    await saveProject(memory, sampleProject(), registry);
    const { fs, touched } = recording(memory);

    const first = await loadProject(fs, registry);
    expect(first.problems).toEqual([]);
    expect(first.project).toEqual(sampleProject());
    const saved = await saveProject(fs, first.project, registry);
    expect(saved.removed).toEqual([]);
    const second = await loadProject(fs, registry);
    expect(second.problems).toEqual([]);
    expect(second.project).toEqual(first.project);

    expect(touched).toContain('msm.project.json');
    expect(touched.filter(isOther)).toEqual([]);
    const snapshot = memory.snapshot();
    for (const [path, bytes] of Object.entries(OTHER_FOLDERS)) {
      expect(snapshot[path], path).toEqual(bytes);
    }
    expect(Object.keys(snapshot).filter(isOther).sort()).toEqual(Object.keys(OTHER_FOLDERS).sort());
  });

  it('are not read as a namespace or an asset', async () => {
    const registry = testRegistry();
    const memory = createMemoryFileSystem(OTHER_FOLDERS);
    await saveProject(memory, sampleProject(), registry);
    const { project } = await loadProject(memory, registry);
    expect(project.namespaces.map((namespace) => namespace.name)).toEqual(['alpha', 'beta']);
    const assets = project.namespaces.flatMap((namespace) =>
      namespace.assets.map((asset) => asset.path),
    );
    expect(assets.some((path) => path.includes('made-up-pack'))).toBe(false);
  });

  it('survive a save that removes element files the manifest no longer lists', async () => {
    const registry = testRegistry();
    const memory = createMemoryFileSystem(OTHER_FOLDERS);
    const first = await saveProject(memory, sampleProject(), registry);
    const fewer = sampleProject();
    fewer.namespaces = fewer.namespaces.filter((namespace) => namespace.name === 'alpha');
    const second = await saveProject(memory, fewer, registry, { manifest: first.manifest });
    expect(second.removed).toEqual(['content/beta/thing/gear.json']);
    const snapshot = memory.snapshot();
    for (const [path, bytes] of Object.entries(OTHER_FOLDERS)) {
      expect(snapshot[path], path).toEqual(bytes);
    }
  });
});
