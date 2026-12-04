/**
 * B749 (B743's follow-up): the offline function checker reads the commands of a building's
 * command blocks in the live pass, so its problems reach Things to fix, each at its block; a
 * building with no command block is not checked, and `checkProject` finds the same problems.
 */
import { createMemoryFileSystem, type Json, type Problem } from '@msm/core';
import { beforeAll, describe, expect, it } from 'vitest';
import type { McfunctionChecker } from '../src/renderer/src/session/mcfunction-problems';
import { newSession, nodeMcfunctionChecker } from './session-fixture';

let checker: McfunctionChecker;

beforeAll(async () => {
  checker = await nodeMcfunctionChecker();
});

/** A chain of two command blocks, the second one's command wrong. */
const chain: Json = {
  size: [2, 1, 1],
  palette: [
    'minecraft:command_block[conditional=false,facing=east]',
    'minecraft:chain_command_block[conditional=false,facing=east]',
  ],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 1],
  ],
  block_entities: [
    { pos: [0, 0, 0], nbt: '{id:"minecraft:command_block",Command:"say hello",auto:0b}' },
    {
      pos: [1, 0, 0],
      nbt: '{id:"minecraft:command_block",Command:"give @p minecraft:bread banana",auto:1b}',
    },
  ],
};

const plain: Json = {
  size: [1, 1, 1],
  palette: ['minecraft:stone'],
  blocks: [[0, 0, 0, 0]],
};

const onBuilding = (problems: readonly Problem[], id: string) =>
  problems.filter((problem) => problem.elementId === id);

describe('command blocks in Things to fix (B749)', () => {
  it('reports the checker’s problems at their block, and none for a building without one', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs, {}, { mcfunction: checker, validationDelay: 0 });
    await session.newProject();
    session.addElement({ id: 'demo:chain', kind: 'minecraft:structure_template', data: chain });
    session.addElement({ id: 'demo:hut', kind: 'minecraft:structure_template', data: plain });
    await session.flushValidation();

    const found = onBuilding(session.snapshot.problems, 'demo:chain').filter(
      (problem) => !problem.code.startsWith('structures.'),
    );
    expect(found.length).toBeGreaterThan(0);
    for (const problem of found) {
      expect(problem.path).toBe('/block_entities/1/nbt');
      expect(problem.message).toMatch(/^The command block at 1, 0, 0: /);
    }
    expect(
      onBuilding(session.snapshot.problems, 'demo:hut').filter(
        (problem) => problem.severity !== 'info',
      ),
    ).toEqual([]);

    const project = session.snapshot.project;
    if (project === null) throw new Error('No project');
    const checked = await session.checkProject(project);
    expect(onBuilding(checked, 'demo:chain').filter((p) => !p.code.startsWith('structures.'))).toEqual(
      found,
    );
  }, 60_000);

  it('drops the problems once the command is put right', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs, {}, { mcfunction: checker, validationDelay: 0 });
    await session.newProject();
    session.addElement({ id: 'demo:chain', kind: 'minecraft:structure_template', data: chain });
    await session.flushValidation();
    expect(
      onBuilding(session.snapshot.problems, 'demo:chain').some(
        (problem) => problem.path === '/block_entities/1/nbt' && problem.severity === 'error',
      ),
    ).toBe(true);
    session.setElementValue(
      'demo:chain',
      '/block_entities/1/nbt',
      '{id:"minecraft:command_block",Command:"give @p minecraft:bread 2",auto:1b}',
    );
    await session.flushValidation();
    expect(
      onBuilding(session.snapshot.problems, 'demo:chain').filter(
        (problem) => problem.severity !== 'info',
      ),
    ).toEqual([]);
  }, 60_000);
});
