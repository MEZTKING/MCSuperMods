/**
 * What runs when (B1249, ADR 0151 D9): the functions graph the live views worker builds from the
 * lowered files with `@msm/sim`'s command reader, and the tree the page draws from it. MSM's own
 * made-up packs only.
 */

import { describe, expect, it } from 'vitest';
import { functionGraph } from '../../../../src/renderer/src/liveviews/functions/graph';
import {
  type FunctionGraph,
  NAMED_AT_THE_TIME,
  type RunsGroup,
  type RunsNode,
  reachedFunctions,
  runsTree,
} from '../../../../src/renderer/src/liveviews/functions/starters';
import { answerRequest, createStore } from '../../../../src/renderer/src/liveviews/worker';
import { everyStarter, facts, MadeUpPack } from './made-up-functions';

function graphOf(pack: MadeUpPack): FunctionGraph {
  return functionGraph(pack.input(), facts());
}

function group(groups: RunsGroup[], key: RunsGroup['key']): RunsGroup {
  const found = groups.find((one) => one.key === key);
  if (found === undefined) throw new Error(`No group ${key}.`);
  return found;
}

const ids = (nodes: readonly RunsNode[]): string[] => nodes.map((node) => node.id);

describe('What runs when: the graph (B1249)', () => {
  it('puts the load and tick tags’ functions under When the world loads and Every tick, through a tag naming a tag', () => {
    const groups = runsTree(graphOf(everyStarter()));
    expect(groups.map((one) => one.key)).toEqual([
      'load',
      'tick',
      'reward',
      'enchantment',
      'dialog',
      'command_block',
      'later',
      'called',
      'nothing',
    ]);
    expect(group(groups, 'load').label).toBe('When the world loads');
    expect(ids(group(groups, 'load').roots)).toEqual(['demo:setup']);
    const tick = group(groups, 'tick');
    expect(tick.label).toBe('Every tick');
    expect(ids(tick.roots)).toEqual(['demo:tick/main']);
    const main = tick.roots[0] as RunsNode;
    expect(main.children.map((child) => [child.id, child.via, child.line])).toEqual([
      ['demo:tick/player', 'call', 1],
      ['demo:later', 'schedule', 2],
      ['demo:ping', 'call', 3],
    ]);
    expect(main.children[1]?.delay).toBe(20);
  });

  it('names an advancement’s reward function with its title', () => {
    const graph = graphOf(everyStarter());
    expect(graph.starters['demo:reward']).toEqual([
      { kind: 'reward', advancement: 'demo:first_star', title: 'First star' },
    ]);
    const reward = group(runsTree(graph), 'reward');
    expect(reward.roots[0]?.cause).toBe('When a player earns “First star”.');
  });

  it('finds an enchantment’s run_function, a dialog’s run_command and a command block in a structure', () => {
    const groups = runsTree(graphOf(everyStarter()));
    expect(ids(group(groups, 'enchantment').roots)).toEqual(['demo:on_hit']);
    expect(group(groups, 'enchantment').roots[0]?.cause).toBe(
      'When the Spark enchantment’s post attack effect happens.',
    );
    expect(ids(group(groups, 'dialog').roots)).toEqual(['demo:pick']);
    expect(ids(group(groups, 'command_block').roots)).toEqual(['demo:button']);
    expect(group(groups, 'command_block').roots[0]?.cause).toBe(
      'When a command block in the building Tower runs.',
    );
  });

  it('finds a dialog text’s click event as well as its actions', () => {
    const pack = new MadeUpPack().fn('demo:clicked', 'say clicked').json('dialog', 'demo:note', {
      type: 'minecraft:notice',
      title: 'Note',
      body: {
        type: 'minecraft:plain_message',
        contents: {
          text: 'Click',
          click_event: { action: 'run_command', command: '/function demo:clicked' },
        },
      },
    });
    expect(graphOf(pack).starters['demo:clicked']).toEqual([
      { kind: 'dialog', dialog: 'demo:note' },
    ]);
  });

  it('puts what a schedule starts under Later, with its delay in words', () => {
    const later = group(runsTree(graphOf(everyStarter())), 'later');
    expect(later.label).toBe('Later');
    expect(ids(later.roots)).toEqual(['demo:later']);
    expect(later.roots[0]?.cause).toBe('Tick / main schedules it 1 second later.');
  });

  it('marks a loop and does not follow it', () => {
    const graph = graphOf(everyStarter());
    expect(graph.cycles).toEqual([['demo:ping', 'demo:pong']]);
    const main = group(runsTree(graph), 'tick').roots[0] as RunsNode;
    const ping = main.children[2] as RunsNode;
    const pong = ping.children[0] as RunsNode;
    expect(pong.id).toBe('demo:pong');
    expect(pong.children.map((child) => [child.id, child.loop])).toEqual([['demo:ping', true]]);
    expect(pong.children[0]?.children).toEqual([]);
  });

  it('says Nothing starts this for an unreached function, and for one only an unreached one runs', () => {
    const graph = graphOf(everyStarter());
    expect(reachedFunctions(graph).has('demo:orphan')).toBe(false);
    const nothing = group(runsTree(graph), 'nothing');
    expect(nothing.label).toBe('Nothing starts this');
    expect(ids(nothing.roots)).toEqual(['demo:caller', 'demo:forgotten', 'demo:orphan']);
    expect(nothing.roots[1]?.cause).toBe(
      'No load or tick list, advancement, enchantment, dialog, command block or other function runs it.',
    );
    expect(nothing.roots[2]?.cause).toBe('Run by Forgotten, which nothing starts.');
  });

  it('says a macro line runs a function named at the time', () => {
    const graph = graphOf(everyStarter());
    expect(graph.dynamic).toEqual([{ from: 'demo:caller', line: 1, via: 'call' }]);
    expect(graph.functions.find((fn) => fn.id === 'demo:caller')?.macro).toBe(true);
    const caller = group(runsTree(graph), 'nothing').roots[0] as RunsNode;
    expect(caller.dynamic).toHaveLength(1);
    expect(NAMED_AT_THE_TIME).toBe('Runs a function named at the time');
  });

  it('lists what other functions run, with who runs them', () => {
    const called = group(runsTree(graphOf(everyStarter())), 'called');
    expect(called.label).toBe('When another function runs it');
    expect(ids(called.roots)).toEqual(['demo:ping', 'demo:pong', 'demo:tick/player']);
    expect(called.roots[0]?.cause).toBe('Run by Pong and Tick / main.');
  });

  it('keeps each function’s first line and the comment it starts with', () => {
    const graph = graphOf(everyStarter());
    const setup = graph.functions.find((fn) => fn.id === 'demo:setup');
    expect(setup).toEqual({
      id: 'demo:setup',
      first: 'scoreboard objectives add points dummy',
      comment: 'Makes the scores the game uses',
      macro: false,
      lines: 1,
    });
  });

  it('expands a function once a group and says the rest are shown above', () => {
    const pack = new MadeUpPack()
      .functionTag('minecraft:tick', ['demo:a', 'demo:b'])
      .fn('demo:a', 'function demo:shared')
      .fn('demo:b', 'function demo:shared')
      .fn('demo:shared', 'function demo:leaf')
      .fn('demo:leaf', 'say leaf');
    const tick = group(runsTree(graphOf(pack)), 'tick');
    const [a, b] = tick.roots as [RunsNode, RunsNode];
    expect(a.children[0]?.children.map((child) => child.id)).toEqual(['demo:leaf']);
    expect(b.children[0]?.shownAbove).toBe(true);
    expect(b.children[0]?.children).toEqual([]);
  });

  it('answers in the live views worker’s function_graph lane', () => {
    const store = createStore();
    answerRequest(
      {
        token: 0,
        lane: '',
        kind: 'data',
        hash: 'h',
        project: {},
        vanillaKey: null,
        facts: facts(),
        registries: null,
      },
      store,
    );
    const answer = answerRequest(
      { token: 1, lane: 'runs', data: 'h', kind: 'function_graph', ...everyStarter().input() },
      store,
    );
    expect(answer?.kind).toBe('result');
    const graph = (answer as { result: FunctionGraph }).result;
    expect(graph.functions.length).toBe(13);
    expect(structuredClone(graph)).toEqual(graph);
  });

  it('reads 1,000 functions and reports the time', () => {
    const pack = new MadeUpPack().functionTag('minecraft:tick', ['demo:f0']);
    for (let i = 0; i < 1000; i += 1) {
      pack.fn(
        `demo:f${i}`,
        '# One of many',
        'execute as @a[tag=playing] at @s run particle minecraft:flame ~ ~1 ~',
        i + 1 < 1000 ? `function demo:f${i + 1}` : 'say done',
        i % 10 === 0 ? `schedule function demo:f${(i + 7) % 1000} 5t` : 'say tick',
      );
    }
    const started = performance.now();
    const graph = graphOf(pack);
    const ms = performance.now() - started;
    const treeStarted = performance.now();
    const groups = runsTree(graph);
    const treeMs = performance.now() - treeStarted;
    console.log(
      `What runs when: 1,000 functions read in ${ms.toFixed(1)} ms, tree in ${treeMs.toFixed(1)} ms`,
    );
    expect(graph.functions).toHaveLength(1000);
    expect(reachedFunctions(graph).size).toBe(1000);
    expect(groups.map((one) => one.key)).toEqual(['tick', 'later', 'called']);
  });
});
