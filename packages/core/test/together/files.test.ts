import { describe, expect, it } from 'vitest';
import {
  assetFilePath,
  FileListError,
  fileList,
  isSharedFile,
  missingBytes,
  sharedFiles,
  TOGETHER_LIMITS,
} from '../../src/together/index';

const SHA = 'ab'.repeat(32);

describe("the mod's own files (ADR 0162 D4, ADR 0153's inPoint)", () => {
  it('shares msm.project.json, content/ and assets/, and nothing else', () => {
    const paths = [
      'msm.project.json',
      'content/ruby/block/ruby.json',
      'assets/ruby/textures/block/ruby.png',
      '.msm/history/index.json',
      '.msm/undo/token',
      '.msm/trash/x.png',
      'original/ruby-1.0.jar',
      'kept/data/ruby/x.json',
      'assets/ruby/.hidden.png',
      'content/.DS_Store',
      'notes.txt',
      '../outside.json',
      '/etc/passwd',
    ];
    expect(paths.filter(isSharedFile)).toEqual(paths.slice(0, 3));
    expect(sharedFiles([...paths].reverse())).toEqual([
      'assets/ruby/textures/block/ruby.png',
      'content/ruby/block/ruby.json',
      'msm.project.json',
    ]);
  });

  it('lists the files a join sends, sorted, leaving out the rest and refusing too much', () => {
    expect(
      fileList([
        { path: 'msm.project.json', sha256: SHA, size: 10 },
        { path: 'original/mod.jar', sha256: SHA, size: 10 },
        { path: 'content/ns/thing/a.json', sha256: SHA, size: 10 },
      ]).map((entry) => entry.path),
    ).toEqual(['content/ns/thing/a.json', 'msm.project.json']);
    expect(() =>
      fileList([
        { path: 'msm.project.json', sha256: SHA, size: 1 },
        { path: 'msm.project.json', sha256: SHA, size: 1 },
      ]),
    ).toThrow(FileListError);
    expect(() =>
      fileList([{ path: 'assets/ns/big.png', sha256: SHA, size: TOGETHER_LIMITS.fileBytes + 1 }]),
    ).toThrow('larger than 16777216 bytes');
    const many = Array.from({ length: 17 }, (_, index) => ({
      path: `assets/ns/${index}.png`,
      sha256: SHA,
      size: TOGETHER_LIMITS.fileBytes,
    }));
    expect(() => fileList(many)).toThrow('larger than 268435456 bytes in all');
  });

  it('asks only for bytes the copy does not hold, each once', () => {
    const other = 'cd'.repeat(32);
    const list = [
      { path: 'assets/ns/a.png', sha256: SHA, size: 1 },
      { path: 'assets/ns/b.png', sha256: SHA, size: 1 },
      { path: 'msm.project.json', sha256: other, size: 1 },
    ];
    expect(missingBytes(list, () => false)).toEqual([SHA, other]);
    expect(missingBytes(list, (sha) => sha === SHA)).toEqual([other]);
  });

  it("names an asset's file and refuses one outside the namespace", () => {
    expect(assetFilePath('ruby', 'textures/block/ruby.png')).toBe(
      'assets/ruby/textures/block/ruby.png',
    );
    expect(() => assetFilePath('ruby', '../../msm.project.json')).toThrow(
      'Not an asset of the mod',
    );
    expect(() => assetFilePath('ruby', '.msm/x')).toThrow('Not an asset of the mod');
  });
});
