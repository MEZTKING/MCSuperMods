import { readFile } from 'node:fs/promises';
import type { BedrockItemTables, ConversionFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { targetById } from '../src/index';

/** The measured item counts of `tools/measure-bedrock-blocks/measured.json` (B1301). */
const MEASURED = new URL('../../../../tools/measure-bedrock-blocks/measured.json', import.meta.url);

async function factsOf(id: string): Promise<ConversionFacts> {
  const facts = await targetById(id)?.target.loadConversionFacts?.();
  if (facts === undefined) throw new Error(`${id} has no conversion facts`);
  return facts;
}

async function tablesOf(id: string): Promise<BedrockItemTables> {
  const tables = await (await factsOf(id)).bedrock.loadItemTables?.();
  if (tables === undefined) throw new Error(`${id} has no item tables`);
  return tables;
}

/** The key of a Bedrock item in `toJava`. */
const keyOf = (item: { name: string; data: number }): string =>
  item.data === 0 ? item.name : `${item.name}:${item.data}`;

describe('the measured item tables (ADR 0155 D7 and A4, plugin API 1.52.0)', () => {
  it('hold every item of mc-26.3: 1,657, two of them not carried', async () => {
    const tables = await tablesOf('mc-26.3');
    expect(Object.keys(tables.toBedrock).length + tables.notCarried.length).toBe(1657);
    expect(tables.notCarried).toEqual(['minecraft:test_block', 'minecraft:test_instance_block']);
    expect(Object.keys(tables.back)).toHaveLength(1657);
  });

  it('rename an item, and answer it back by its Bedrock name', async () => {
    const tables = await tablesOf('mc-26.3');
    expect(tables.toBedrock['minecraft:cobweb']).toEqual({ name: 'minecraft:web', data: 0 });
    expect(tables.toJava['minecraft:web']).toBe('minecraft:cobweb');
  });

  it.each([['minecraft:red_bed'], ['minecraft:blue_banner']])(
    'give %s of a colour a data value, answered back by name and data',
    async (java) => {
      const tables = await tablesOf('mc-26.3');
      const item = tables.toBedrock[java];
      expect(item?.data).not.toBe(0);
      expect(tables.toJava[keyOf(item as { name: string; data: number })]).toBe(java);
    },
  );

  it('name the four items that come back as another item', async () => {
    const tables = await tablesOf('mc-26.3');
    const other = Object.entries(tables.back)
      .filter(([java, back]) => back !== java && back !== 'minecraft:air')
      .sort(([a], [b]) => (a < b ? -1 : 1));
    expect(other).toEqual([
      ['minecraft:debug_stick', 'minecraft:stick'],
      ['minecraft:furnace_minecart', 'minecraft:minecart'],
      ['minecraft:knowledge_book', 'minecraft:book'],
      ['minecraft:spectral_arrow', 'minecraft:arrow'],
    ]);
  });

  it('hold every item of mc-26.4: 1,685, the four of measured.json and the two test blocks not carried', async () => {
    const tables = await tablesOf('mc-26.4');
    expect(Object.keys(tables.toBedrock).length + tables.notCarried.length).toBe(1685);
    const measured = JSON.parse(await readFile(MEASURED, 'utf8')) as {
      'mc-26.4': { items: { javaItems: number; notInFormat: string } };
    };
    expect(measured['mc-26.4'].items.javaItems).toBe(1685);
    // The four that reach Bedrock as nothing on 26.4 alone, and the two test blocks of 26.3's
    // measurement, which the derived rows keep.
    expect(tables.notCarried).toEqual(
      [
        ...measured['mc-26.4'].items.notInFormat.split(' '),
        'minecraft:test_block',
        'minecraft:test_instance_block',
      ].sort(),
    );
  });

  it('keep the tables module and the unpacker the same file in both targets', async () => {
    for (const file of ['tables/index.ts', 'tables/items-unpack.ts']) {
      const [older, newer] = await Promise.all(
        ['mc-26.3', 'mc-26.4'].map((id) =>
          readFile(new URL(`../../${id}/src/conversion-facts/${file}`, import.meta.url), 'utf8'),
        ),
      );
      expect(newer, file).toBe(older);
    }
  });

  it('resolve to the same object on every call, as the block tables do', async () => {
    for (const id of ['mc-26.3', 'mc-26.4']) {
      const facts = await factsOf(id);
      const [first, second] = await Promise.all([
        facts.bedrock.loadItemTables?.(),
        facts.bedrock.loadItemTables?.(),
      ]);
      expect(first).toBeDefined();
      expect(second).toBe(first);
      expect(await facts.bedrock.loadItemTables?.()).toBe(first);
      expect(await facts.bedrock.loadBlockTables()).toBe(await facts.bedrock.loadBlockTables());
    }
  });
});
