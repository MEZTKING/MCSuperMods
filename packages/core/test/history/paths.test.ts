import { describe, expect, it } from 'vitest';
import {
  assetOfPath,
  blobPath,
  elementOfPath,
  HISTORY_DIR,
  inPoint,
  pointPath,
  sequenceOfPointFile,
} from '../../src/index';
import { testRegistry } from '../helpers/kinds';

describe('what a point holds', () => {
  it('holds the project file, content and assets', () => {
    expect(inPoint('msm.project.json')).toBe(true);
    expect(inPoint('content/demo/thing/ruby.json')).toBe(true);
    expect(inPoint('assets/demo/textures/block/ruby.png')).toBe(true);
  });

  it('never holds .msm, original, other root files or dot names', () => {
    for (const path of [
      '.msm/history/index.json',
      '.msm/undo/1.png',
      'original/mod.jar',
      'README.md',
      '.git/HEAD',
      'content',
      'assets/demo/.DS_Store',
      'content/demo/.hidden/x.json',
      '../outside.json',
      '/abs/path',
      'content//x.json',
    ]) {
      expect(inPoint(path), path).toBe(false);
    }
  });

  it('names the store paths', () => {
    expect(HISTORY_DIR).toBe('.msm/history');
    expect(blobPath('ab'.repeat(32))).toBe(`.msm/history/blobs/ab/${'ab'.repeat(32)}.gz`);
    expect(() => blobPath('xyz')).toThrow();
    expect(pointPath(12)).toBe('.msm/history/points/12.json');
    expect(() => pointPath(-1)).toThrow();
    expect(sequenceOfPointFile('12.json')).toBe(12);
    expect(sequenceOfPointFile('012.json')).toBeUndefined();
    expect(sequenceOfPointFile('index.json')).toBeUndefined();
  });
});

describe('elements and assets from paths', () => {
  const registry = testRegistry();

  it('reads the id and kind of an element file by its kind-folder', () => {
    expect(elementOfPath('content/demo/thing/gems/ruby.json', registry)).toEqual({
      path: 'content/demo/thing/gems/ruby.json',
      id: 'demo:gems/ruby',
      kind: 'test:thing',
      folder: 'thing',
    });
    expect(elementOfPath('content/demo/test/nested/ruby.json', registry)).toMatchObject({
      id: 'demo:ruby',
      kind: 'test:nested',
      folder: 'test/nested',
    });
  });

  it('keeps two kinds with one id apart (ADR 0156)', () => {
    const a = elementOfPath('content/demo/thing/ruby.json', registry);
    const b = elementOfPath('content/demo/test/nested/ruby.json', registry);
    expect(a?.id).toBe(b?.id);
    expect(a?.kind).not.toBe(b?.kind);
  });

  it('reads unknown kinds from _unknown and folders no kind owns', () => {
    expect(elementOfPath('content/demo/_unknown/other/widget/ruby.json', registry)).toMatchObject({
      id: 'demo:ruby',
      kind: 'other:widget',
      folder: '_unknown/other/widget',
    });
    expect(elementOfPath('content/demo/mystery/ruby.json', registry)).toMatchObject({
      id: 'demo:ruby',
      kind: undefined,
      folder: 'mystery',
    });
    expect(elementOfPath('content/demo/thing.json', registry)).toBeUndefined();
    expect(elementOfPath('content/demo/thing/ruby.txt', registry)).toBeUndefined();
    expect(elementOfPath('assets/demo/thing/ruby.json', registry)).toBeUndefined();
  });

  it("reads an asset's namespace and path", () => {
    expect(assetOfPath('assets/demo/textures/ruby.png')).toEqual({
      path: 'assets/demo/textures/ruby.png',
      namespace: 'demo',
      assetPath: 'textures/ruby.png',
    });
    expect(assetOfPath('assets/demo')).toBeUndefined();
    expect(assetOfPath('content/demo/x.json')).toBeUndefined();
  });
});
