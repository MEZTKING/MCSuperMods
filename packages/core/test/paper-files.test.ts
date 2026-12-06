import { describe, expect, it } from 'vitest';
import { isPaperOnlyFile, PAPER_FOLDER, paperFilePath } from '../src/index';

describe('Paper-only files (ADR 0134 D10, B785)', () => {
  it('builds the path of a game’s Paper settings', () => {
    expect(PAPER_FOLDER).toBe('paper');
    expect(paperFilePath('demo', 'arena/spleef')).toBe('msm/demo/paper/arena/spleef.json');
  });

  it('knows a Paper-only file by its layer and path', () => {
    const path = paperFilePath('demo', 'spleef');
    expect(isPaperOnlyFile({ path, layer: 'msm' })).toBe(true);
    expect(isPaperOnlyFile({ path })).toBe(true);
    expect(isPaperOnlyFile({ path, layer: 'datapack' })).toBe(false);
    expect(isPaperOnlyFile({ path: 'msm/demo/block/paper.json', layer: 'msm' })).toBe(false);
    expect(isPaperOnlyFile({ path: 'msm/paper/block/x.json', layer: 'msm' })).toBe(false);
    expect(isPaperOnlyFile({ path: 'msm/demo/paper/', layer: 'msm' })).toBe(false);
    expect(isPaperOnlyFile({ path: 'data/demo/paper/x.json', layer: 'msm' })).toBe(false);
  });
});
