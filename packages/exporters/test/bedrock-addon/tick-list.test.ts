/**
 * `functions/tick.json` names only the functions the add-on holds (B1331, after B1309's note):
 * a function left out, missing or Minecraft's own is dropped from the list and named, and with
 * none left the file is not written and the tag is left out. A tick list of your own (FX11) is
 * written as written, or its values added to the tag's.
 */
import type { Element } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/bedrock-addon/assemble';
import { functionElement, inputOf, settingOf } from './commands/support';

/** The `#minecraft:tick` tag listing these functions. */
function tickTag(values: readonly string[]): Element {
  return {
    formatVersion: 1,
    id: 'minecraft:tick' as Element['id'],
    kind: 'minecraft:tag/function',
    data: { replace: false, values: [...values] },
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** The add-on's `tick.json`, if written, and the plan's lines of the tag. */
async function exported(elements: readonly Element[]) {
  const setting = await settingOf();
  const input = await inputOf(setting, elements);
  const result = build({ ...input, output: 'folders' });
  const tickPath = setting.facts.paths.behaviour.tickList;
  const file = result.files.find((one) => one.path.endsWith(`/${tickPath}`));
  const tick = file === undefined ? undefined : JSON.parse(new TextDecoder().decode(file.bytes));
  const tag = result.plan.elements.find((one) => one.id === 'minecraft:tick');
  const lines = result.plan.leftOut.filter((line) => line.element.id === 'minecraft:tick');
  return { tick, tag, lines, report: result.report };
}

describe('tick.json (B1331)', () => {
  it('drops a function that is left out or missing, naming each', async () => {
    const { tick, tag, lines } = await exported([
      functionElement('demo:fine', ['say fine']),
      functionElement('demo:java_only', ['data merge entity @s {Glowing:1b}']),
      tickTag(['demo:fine', 'demo:java_only', { id: 'demo:gone', required: false } as never]),
    ]);
    expect(tick).toEqual({ values: ['demo/fine'] });
    expect(tag?.status).toBe('changes');
    expect(lines.map((line) => [line.part, line.reason, line.words])).toEqual([
      [
        'the function demo:java_only',
        'missing-name',
        'It does not go to Bedrock, so it is not run every tick.',
      ],
    ]);
  });

  it("drops Minecraft's own functions", async () => {
    const { tick, lines } = await exported([
      functionElement('demo:fine', ['say fine']),
      functionElement('minecraft:own', ['say own']),
      tickTag(['demo:fine', 'minecraft:own']),
    ]);
    expect(tick).toEqual({ values: ['demo/fine'] });
    expect(lines.map((line) => [line.part, line.reason])).toEqual([
      ['the function minecraft:own', 'minecraft-content'],
    ]);
  });

  it('writes no tick.json when no function in it goes, and leaves the tag out', async () => {
    const { tick, tag, lines, report } = await exported([
      functionElement('demo:java_only', ['data merge entity @s {}']),
      tickTag(['demo:java_only']),
    ]);
    expect(tick).toBeUndefined();
    expect(tag?.status).toBe('left-out');
    expect(lines.find((line) => line.part === undefined)?.words).toBe(
      'None of the functions it runs every tick goes to Bedrock.',
    );
    expect(report).toContain(
      '    minecraft:tick: None of the functions it runs every tick goes to Bedrock.\n' +
        '      - the function demo:java_only: It does not go to Bedrock, so it is not run every tick.\n',
    );
  });

  it('keeps a list whose functions all go as it is', async () => {
    const { tick, tag, lines } = await exported([
      functionElement('demo:a', ['say a']),
      functionElement('demo:b', ['say b']),
      tickTag(['demo:a', 'demo:b']),
    ]);
    expect(tick).toEqual({ values: ['demo/a', 'demo/b'] });
    expect(tag?.status).toBe('goes');
    expect(lines).toEqual([]);
  });

  it('writes a tick list of your own as written when no tag writes one (FX11, G3)', async () => {
    const setting = await settingOf();
    const tickPath = setting.facts.paths.behaviour.tickList;
    const text = '{\n  "values": [\n    "demo/fine"\n  ]\n}\n';
    const input = await inputOf(setting, [functionElement('demo:fine', ['say fine'])]);
    const result = build({
      ...input,
      output: 'folders',
      elements: [...input.elements, ownTick(tickPath, text)],
    });
    const file = result.files.find((one) => one.path.endsWith(`/${tickPath}`));
    expect(new TextDecoder().decode(file?.bytes)).toBe(text);
    expect(result.plan.elements.find((one) => one.id === 'demo:tick')?.status).toBe('goes');
  });

  it("adds a tick list of your own to the tag's, the tag's values first (FX11, G3)", async () => {
    const setting = await settingOf();
    const tickPath = setting.facts.paths.behaviour.tickList;
    const input = await inputOf(setting, [
      functionElement('demo:fine', ['say fine']),
      functionElement('demo:more', ['say more']),
      tickTag(['demo:fine']),
    ]);
    const result = build({
      ...input,
      output: 'folders',
      elements: [...input.elements, ownTick(tickPath, '{ "values": ["demo/more", "demo/fine"] }')],
    });
    const files = result.files.filter((one) => one.path.endsWith(`/${tickPath}`));
    expect(files).toHaveLength(1);
    expect(JSON.parse(new TextDecoder().decode(files[0]?.bytes))).toEqual({
      values: ['demo/fine', 'demo/more'],
    });
    expect(
      result.plan.elements.filter((one) => one.id === 'demo:tick' || one.id === 'minecraft:tick'),
    ).toEqual([
      expect.objectContaining({ id: 'minecraft:tick', status: 'goes' }),
      expect.objectContaining({ id: 'demo:tick', status: 'goes' }),
    ]);
    expect(result.problems.filter((one) => one.code === 'bedrock.path-conflict')).toEqual([]);
  });
});

/** A tick list of your own (`msm:bedrock_file`), as `@msm/plugin-bedrock` lowers it. */
function ownTick(path: string, text: string) {
  return {
    element: { id: 'demo:tick', kind: 'msm:bedrock_file' },
    lowering: {
      files: [{ pack: 'behaviour' as const, path, contents: { text } }],
      entries: [],
      leftOut: [],
    },
  };
}
