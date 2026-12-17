import { describe, expect, it } from 'vitest';
import { bedrockFileText, isBedrockBinaryFile } from '../../../src/index';
import { madeUpBedrockBehaviourPack } from '../../helpers/made-up-packs';
import { addonFacts } from './facts';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

describe("a Bedrock pack's files read whole (ADR 0160 D4, BPQ4)", () => {
  it('reads every file of a made-up behaviour pack as its whole text, byte for byte', async () => {
    const facts = await addonFacts();
    const files = madeUpBedrockBehaviourPack(facts);
    expect(Object.keys(files).length).toBeGreaterThan(4);
    for (const [path, text] of Object.entries(files)) {
      if (typeof text !== 'string') throw new Error(`${path} is not text in the made-up pack.`);
      expect(isBedrockBinaryFile(path, facts), path).toBe(false);
      const bytes = encode(text);
      const read = bedrockFileText(bytes);
      expect(read, path).toBe(text);
      expect(encode(read ?? '')).toEqual(bytes);
    }
  });

  it('tells a structure from text by the facts, whatever the case of its ending', async () => {
    const facts = await addonFacts();
    const structure = facts.paths.extensions.structure;
    const folder = facts.paths.behaviour.structures;
    expect(isBedrockBinaryFile(`${folder}/msm/hut${structure}`, facts)).toBe(true);
    expect(isBedrockBinaryFile(`${folder}/msm/HUT${structure.toUpperCase()}`, facts)).toBe(true);
    expect(isBedrockBinaryFile(`${facts.paths.behaviour.functions}/msm/a.mcfunction`, facts)).toBe(
      false,
    );
    expect(isBedrockBinaryFile('trading/msm/trades.json', facts)).toBe(false);
    expect(isBedrockBinaryFile('scripts/main.js', facts)).toBe(false);
    expect(isBedrockBinaryFile('README', facts)).toBe(false);
  });

  it('takes the structure ending alone when the facts have no list of binary endings', async () => {
    const { behaviourFiles: _, ...facts } = await addonFacts();
    const structure = facts.paths.extensions.structure;
    expect(isBedrockBinaryFile(`a/b${structure}`, facts)).toBe(true);
    expect(isBedrockBinaryFile('a/b.json', facts)).toBe(false);
  });

  it('keeps a byte order mark, line endings and a missing last line feed', () => {
    for (const text of ['\uFEFF{"a": 1}\r\n', 'say one\r\nsay two', '', 'é ü 漢字 🙂\n']) {
      expect(bedrockFileText(encode(text))).toBe(text);
    }
  });

  it('reads nothing from bytes that are not UTF-8 or do not encode back the same', () => {
    expect(bedrockFileText(Uint8Array.from([0xff, 0xfe, 0x41, 0x00]))).toBeNull();
    expect(bedrockFileText(Uint8Array.from([0x7b, 0xc3]))).toBeNull();
    // An over-long form of `/`: a decoder that is not strict would read it as `/`.
    expect(bedrockFileText(Uint8Array.from([0xc0, 0xaf]))).toBeNull();
  });
});
