import { describe, expect, it } from 'vitest';
import { readBedrockLang, readBedrockLangBytes } from '../../../src/index';
import { addonFacts } from './facts';

describe('readBedrockLang (ADR 0151 R4)', () => {
  it('reads key=words lines past comments, blank lines and a trailing tab comment', async () => {
    const comment = (await addonFacts()).reading?.langComment as string;
    const text = [
      `${comment} MSM made-up words`,
      '',
      'pack.name=MSM made-up looks',
      `tile.msm:soft.name=Soft stone\t${comment} a note`,
      `  ${comment} an indented comment`,
      'item.msm:lump.name=A lump = two words\t\t',
      'words.with.hash=Number ## one',
    ].join('\r\n');
    const lang = readBedrockLang(text, comment);
    expect(lang.lines.map((line) => [line.key, line.text, line.line])).toEqual([
      ['pack.name', 'MSM made-up looks', 3],
      ['tile.msm:soft.name', 'Soft stone', 4],
      ['item.msm:lump.name', 'A lump = two words', 6],
      ['words.with.hash', 'Number ## one', 7],
    ]);
    expect(lang.skipped).toEqual([]);
  });

  it('lists lines it cannot read and keeps the first words of a key', () => {
    const lang = readBedrockLang('no equals here\n=no key\na=first\na=second\n', '##');
    expect(lang.lines).toEqual([{ key: 'a', text: 'first', line: 3 }]);
    expect(lang.skipped).toEqual([
      { line: 1, reason: 'no-equals' },
      { line: 2, reason: 'no-key' },
      { line: 4, reason: 'repeated' },
    ]);
  });

  it('looks past a byte order mark and reads old Mac line ends and UTF-8', () => {
    const bytes = new TextEncoder().encode('﻿a=Grüß\rb=été');
    expect(readBedrockLangBytes(bytes, '##').lines.map((line) => line.text)).toEqual([
      'Grüß',
      'été',
    ]);
  });
});
