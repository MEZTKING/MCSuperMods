/**
 * Functions on Bedrock (ADR 0155 D13 and A10, B1309): a function's file at its Bedrock name
 * with its lines as a `function_lines` reference for the assembler's translator, and
 * `#minecraft:tick` as `tick.json` with the project's functions it names; the load tag and every
 * other function tag left out by name.
 */
import type { BedrockAddonFacts, BedrockLowerContext, Element, TargetFacts } from '@msm/plugin-api';
import { bedrockRef } from '@msm/plugin-api';
import { defaultTargetId, targetById } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';

const kinds = plugin.contributes.elementKinds ?? [];

function element(id: Element['id'], kind: string, data: Element['data']): Element {
  return { formatVersion: 1, id, kind, data, meta: { createdAt: '2026-12-11T00:00:00.000Z' } };
}

async function lower(subject: Element, project: readonly Element[] = []) {
  const facts = (await targetById(
    defaultTargetId,
  )?.target.loadBedrockAddonFacts?.()) as BedrockAddonFacts;
  const context: BedrockLowerContext = {
    facts,
    target: {} as TargetFacts,
    bedrockId: subject.id.replace(/\//g, '_'),
    pictureOf: () => undefined,
    projectElement: (kind, id) => project.find((one) => one.kind === kind && one.id === id),
  };
  const kind = kinds.find((one) => one.id === subject.kind);
  return kind?.lowerBedrock?.(subject, context);
}

const fn = (id: Element['id'], lines: string[] = ['say hi']): Element =>
  element(id, 'minecraft:function', { lines });
const tag = (id: Element['id'], values: Element['data']): Element =>
  element(id, 'minecraft:tag/function', { replace: false, values });

describe('functions on Bedrock (ADR 0155 D13)', () => {
  it('writes a function at its Bedrock name with its lines for the translator', async () => {
    const lowering = await lower(fn('demo:game/start', ['say go', 'tp @a 0 64 0']));
    expect(lowering).toEqual({
      files: [
        {
          pack: 'behaviour',
          path: 'functions/demo/game/start.mcfunction',
          contents: {
            lines: bedrockRef(
              'function_lines',
              { path: 'demo:game/start', lines: ['say go', 'tp @a 0 64 0'] },
              undefined,
              '/lines',
            ),
          },
        },
      ],
      entries: [],
      leftOut: [],
    });
  });

  it('lists the tick tag in tick.json, through the tags it holds, each function once', async () => {
    const project = [
      fn('demo:loop'),
      fn('demo:timer'),
      fn('minecraft:clock'),
      tag('demo:loops', ['demo:loop', { id: 'demo:timer', required: true }]),
    ];
    const tick = tag('minecraft:tick', ['#demo:loops', 'demo:loop', 'clock']);
    expect(await lower(tick, [...project, tick])).toEqual({
      files: [
        {
          pack: 'behaviour',
          path: 'functions/tick.json',
          contents: { json: { values: ['demo/loop', 'demo/timer', 'minecraft/clock'] } },
        },
      ],
      entries: [],
      leftOut: [],
    });
  });

  it('names a function the tick tag needs and the project lacks, and skips one it does not', async () => {
    const tick = tag('minecraft:tick', [
      'demo:gone',
      { id: 'demo:optional', required: false },
      'demo:here',
    ]);
    const lowering = await lower(tick, [tick, fn('demo:here')]);
    expect(lowering?.files[0]?.contents).toEqual({ json: { values: ['demo/here'] } });
    expect(lowering?.leftOut).toEqual([
      {
        element: { id: 'minecraft:tick', kind: 'minecraft:tag/function' },
        part: 'demo:gone',
        reason: 'missing-name',
        words: 'The project has no function demo:gone.',
        at: '/values/0',
      },
    ]);
  });

  it('leaves out the load tag and every other function tag', async () => {
    const load = await lower(tag('minecraft:load', ['demo:setup']));
    expect(load?.files).toEqual([]);
    expect(load?.leftOut).toEqual([
      {
        element: { id: 'minecraft:load', kind: 'minecraft:tag/function' },
        reason: 'no-twin',
        words: 'Bedrock has no list of functions run when a world loads.',
      },
    ]);
    const other = await lower(tag('demo:all', ['demo:setup']));
    expect(other?.leftOut[0]?.reason).toBe('no-twin');
  });
});
