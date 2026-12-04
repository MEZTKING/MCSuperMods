/// <reference types="node" />
/**
 * B743: the command builder's model over the real vendored command tree of 26.3 (the tree the
 * offline function checker reads): reading lines back into steps, what may come next, the
 * pickers of the arguments, the steps added on their own, and each line's sentence.
 */
import { describe, expect, it } from 'vitest';
import { forbiddenIn } from '../../../src/renderer/src/components/ai/ai-words';
import {
  argumentPicker,
  defaultValue,
  whoChoices,
} from '../../../src/renderer/src/components/command-builder/arguments';
import { extendSteps } from '../../../src/renderer/src/components/command-builder/CommandBuilder';
import {
  commandSentence,
  commandWords,
} from '../../../src/renderer/src/components/command-builder/sentence';
import {
  type CommandNode,
  type CommandStep,
  lineOf,
  nextChoices,
  readLine,
  walk,
} from '../../../src/renderer/src/components/command-builder/tree';
import { realCommandData } from './fixtures';

const data = realCommandData();
const tree: CommandNode = data.tree;
const lit = (name: string): CommandStep => ({ kind: 'literal', name });

describe('reading a line back into steps', () => {
  it('give, with and without a count', () => {
    expect(readLine(tree, '/give @p bread')).toEqual({
      steps: [
        lit('give'),
        { kind: 'argument', name: 'targets', value: '@p' },
        { kind: 'argument', name: 'item', value: 'bread' },
      ],
      whole: true,
      complete: true,
    });
    const five = readLine(
      tree,
      'give @a[distance=..5] minecraft:diamond[minecraft:rarity="epic"] 5',
    );
    expect(five.complete).toBe(true);
    expect(five.steps.map((step) => (step.kind === 'literal' ? step.name : step.value))).toEqual([
      'give',
      '@a[distance=..5]',
      'minecraft:diamond[minecraft:rarity="epic"]',
      '5',
    ]);
  });

  it('tp to a place (three words) through its redirect to teleport', () => {
    const read = readLine(tree, 'tp 10 ~1 -3');
    expect(read.complete).toBe(true);
    expect(read.steps).toEqual([
      lit('tp'),
      { kind: 'argument', name: 'location', value: '10 ~1 -3' },
    ]);
  });

  it('scoreboard players set', () => {
    const read = readLine(tree, 'scoreboard players set @s points 3');
    expect(read.complete).toBe(true);
    expect(read.steps.map((step) => step.name)).toEqual([
      'scoreboard',
      'players',
      'set',
      'targets',
      'objective',
      'score',
    ]);
  });

  it('execute as ... run, back to the root after run', () => {
    const read = readLine(tree, 'execute as @a at @s run say Hello there');
    expect(read.complete).toBe(true);
    expect(read.steps.map((step) => step.name)).toEqual([
      'execute',
      'as',
      'targets',
      'at',
      'targets',
      'run',
      'say',
      'message',
    ]);
    expect(read.steps.at(-1)).toEqual({ kind: 'argument', name: 'message', value: 'Hello there' });
    expect(lineOf(read.steps)).toBe('execute as @a at @s run say Hello there');
  });

  it('an unfinished line is whole but not complete; nonsense is neither', () => {
    expect(readLine(tree, 'scoreboard players')).toMatchObject({ whole: true, complete: false });
    expect(readLine(tree, 'notacommand at all')).toMatchObject({ whole: false, complete: false });
    expect(readLine(tree, '')).toEqual({ steps: [], whole: true, complete: false });
  });
});

describe('what may come next', () => {
  it('after scoreboard: objectives or players', () => {
    expect(nextChoices(tree, [lit('scoreboard')]).literals).toEqual(['objectives', 'players']);
    expect(nextChoices(tree, [lit('scoreboard')]).canEnd).toBe(false);
  });

  it('after execute as <who>: the subcommands again, through the redirect', () => {
    const steps = [
      lit('execute'),
      lit('as'),
      { kind: 'argument', name: 'targets', value: '@a' } as const,
    ];
    const next = nextChoices(tree, steps);
    expect(next.literals).toEqual(expect.arrayContaining(['as', 'at', 'if', 'run', 'unless']));
    expect(walk(tree, steps).valid).toBe(3);
  });

  it('after run: every command', () => {
    const next = nextChoices(tree, [lit('execute'), lit('run')]);
    expect(next.literals).toEqual(expect.arrayContaining(['give', 'say', 'tp']));
  });
});

describe('the pickers and the steps added on their own', () => {
  it('who, a thing, a number, a place', () => {
    const at = (path: string[]) => {
      let node: CommandNode | undefined = tree;
      for (const name of path) node = node?.children?.[name];
      return node as CommandNode;
    };
    const targets = argumentPicker('targets', at(['give', 'targets']));
    expect(targets).toMatchObject({ kind: 'who', label: 'Who', playersOnly: true });
    expect(whoChoices(targets).map((choice) => choice.value)).toEqual(['@p', '@s', '@r', '@a']);
    const item = argumentPicker('item', at(['give', 'targets', 'item']));
    expect(item).toMatchObject({ kind: 'thing', registry: 'item', label: 'Item' });
    expect(defaultValue(item, data.registries.item)).toBe('bread');
    const count = argumentPicker('count', at(['give', 'targets', 'item', 'count']));
    expect(count).toMatchObject({ kind: 'number', integer: true, label: 'How many' });
    expect(defaultValue(count)).toBe('1');
    expect(argumentPicker('location', at(['teleport', 'location']))).toMatchObject({
      kind: 'where',
    });
  });

  it('give fills who and the item; scoreboard players set fills who, the score and the number', () => {
    expect(lineOf(extendSteps(data, [lit('give')]))).toBe('give @p bread');
    expect(lineOf(extendSteps(data, [lit('scoreboard'), lit('players'), lit('set')]))).toBe(
      'scoreboard players set @p points 1',
    );
    // tp has three ways on: nothing is added.
    expect(lineOf(extendSteps(data, [lit('tp')]))).toBe('tp');
    expect(lineOf(extendSteps(data, [lit('execute'), lit('as')]))).toBe('execute as @p');
  });
});

describe('each line in plain words', () => {
  const cases: [string, string][] = [
    ['give @p bread', 'Gives the nearest player 1 bread.'],
    ['give @a diamond 5', 'Gives every player 5 diamonds.'],
    ['give @a diamond 1', 'Gives every player 1 diamond.'],
    ['give @a bread 2', 'Gives every player 2 bread.'],
    ['give @a golden_apple 3', 'Gives every player 3 golden apples.'],
    ['give @a torch 4', 'Gives every player 4 torches.'],
    ['tp @s 10 64 -3', 'Moves whoever runs it to x 10, y 64, z -3.'],
    ['tp ~ ~5 ~', 'Moves whoever runs it to near where it runs.'],
    ['scoreboard players set @p points 3', 'Sets the “points” score of the nearest player to 3.'],
    ['execute as @a run say Hello', 'As every player: says “Hello” in the chat.'],
    [
      'execute as @a at @s if block ~ ~-1 ~ gold_block run effect give @s speed 5',
      'As every player, at where they are, if the block at near where it runs is gold block: gives whoever runs it the speed effect for 5 seconds.',
    ],
    ['say The chain starts here', 'Says “The chain starts here” in the chat.'],
    ['', 'Does nothing yet: pick a command.'],
    ['locate structure village_plains', 'Runs the locate command.'],
  ];
  it.each(cases)('%s', (line, words) => {
    expect(commandSentence(line)).toBe(words);
    expect(forbiddenIn(commandSentence(line))).toEqual([]);
  });

  it('says ids as words, never as ids', () => {
    expect(commandSentence('give @p minecraft:diamond_sword')).toBe(
      'Gives the nearest player 1 diamond sword.',
    );
    expect(commandSentence('function demo:round/start')).not.toMatch(/demo:/);
  });

  it('keeps brackets and quotes in one word', () => {
    expect(commandWords('tellraw @a[tag=x, limit=1] {"text":"a b"}')).toEqual([
      'tellraw',
      '@a[tag=x, limit=1]',
      '{"text":"a b"}',
    ]);
  });
});
