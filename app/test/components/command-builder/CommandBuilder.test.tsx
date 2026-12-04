// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B743: the command builder over the real command tree of 26.3: `give`, `tp`, `scoreboard
 * players set` and `execute as ... run` made by picking, each pick one new line (one undo step
 * for the host), the line, its sentence and the Try it mark following each pick, the offline
 * checker's problems shown, a hand-written line kept, and everything in plain words.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandBuilder } from '../../../src/renderer/src/components/command-builder/CommandBuilder';
import type { CommandSources } from '../../../src/renderer/src/components/command-builder/data';
import { expectPlain } from '../plain-sweep';
import { testSources } from './fixtures';

afterEach(cleanup);

/** The builder holding its own line; `commits` records each committed line. */
function Harness(props: { start: string; sources: CommandSources; commits: string[] }) {
  const [line, setLine] = useState(props.start);
  return (
    <CommandBuilder
      value={line}
      onChange={(next) => {
        props.commits.push(next);
        setLine(next);
      }}
      targetId="mc-26.3"
      project={null}
      testId="cb"
      sources={props.sources}
    />
  );
}

async function setup(start = '', sources: CommandSources = testSources(), ready = 'cb-command') {
  const commits: string[] = [];
  render(<Harness start={start} sources={sources} commits={commits} />);
  await screen.findByTestId(ready);
  return { commits, sources };
}

const line = () => screen.getByTestId('cb-line').textContent;
const sentence = () => screen.getByTestId('cb-sentence').textContent;
const pick = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
const type = (testId: string, value: string) => {
  const input = screen.getByTestId(testId);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('the command builder', () => {
  it('builds give: the who and the item come on their own, then a count', async () => {
    const { commits } = await setup();
    expect(line()).toBe('(none yet)');
    expect(sentence()).toBe('Does nothing yet: pick a command.');
    pick('cb-command', 'give');
    expect(line()).toBe('give @p bread');
    expect(sentence()).toBe('Gives the nearest player 1 bread.');
    pick('cb-step-2', 'diamond');
    expect(line()).toBe('give @p diamond');
    pick('cb-step-1', '@a');
    pick('cb-next', 'argument:count');
    expect(line()).toBe('give @a diamond 1');
    type('cb-step-3', '5');
    expect(line()).toBe('give @a diamond 5');
    expect(sentence()).toBe('Gives every player 5 diamonds.');
    // One committed line per pick: one undo step each for the host.
    expect(commits).toEqual([
      'give @p bread',
      'give @p diamond',
      'give @a diamond',
      'give @a diamond 1',
      'give @a diamond 5',
    ]);
    await waitFor(() => expect(screen.getByTestId('cb-tryit').dataset.runs).toBe('true'));
    expect(screen.getByTestId('cb-tryit').textContent).toBe('Try it runs this in the app.');
    expectPlain(screen.getByTestId('cb'));
  });

  it('builds tp to a place, one number at a time', async () => {
    await setup();
    pick('cb-command', 'tp');
    expect(line()).toBe('tp');
    pick('cb-next', 'argument:location');
    expect(line()).toBe('tp ~ ~ ~');
    expect(sentence()).toBe('Moves whoever runs it to where it runs.');
    type('cb-step-1-x', '10');
    type('cb-step-1-y', '64');
    type('cb-step-1-z', '-3');
    expect(line()).toBe('tp 10 64 -3');
    expect(sentence()).toBe('Moves whoever runs it to x 10, y 64, z -3.');
    expectPlain(screen.getByTestId('cb'));
  });

  it('builds scoreboard players set', async () => {
    await setup();
    pick('cb-command', 'scoreboard');
    pick('cb-next', 'literal:players');
    pick('cb-next', 'literal:set');
    expect(line()).toBe('scoreboard players set @p points 1');
    type('cb-step-5', '3');
    expect(line()).toBe('scoreboard players set @p points 3');
    expect(sentence()).toBe('Sets the “points” score of the nearest player to 3.');
    // A literal step can be changed in place: set becomes add.
    pick('cb-step-2', 'add');
    expect(line()).toBe('scoreboard players add @p points 1');
    expect(sentence()).toBe('Adds 1 to the “points” score of the nearest player.');
    expectPlain(screen.getByTestId('cb'));
  });

  it('builds execute as ... run, then a whole command after run', async () => {
    await setup();
    pick('cb-command', 'execute');
    pick('cb-next', 'literal:as');
    expect(line()).toBe('execute as @p');
    pick('cb-step-2', '@a');
    pick('cb-next', 'literal:run');
    pick('cb-next', 'literal:say');
    expect(line()).toBe('execute as @a run say Hello');
    type('cb-step-5', 'Good luck');
    expect(line()).toBe('execute as @a run say Good luck');
    expect(sentence()).toBe('As every player: says “Good luck” in the chat.');
    expectPlain(screen.getByTestId('cb'));
  });

  it('marks a line Try it does not run, and shows the checker’s problems', async () => {
    const sources = testSources();
    sources.check.mockResolvedValue([
      {
        severity: 'error',
        code: 'mcfunction.parse',
        message: 'Expected a whole number here.',
        line: 0,
        start: 0,
        end: 1,
        offset: { start: 0, end: 1 },
      },
    ]);
    await setup('summon pig', sources);
    await waitFor(() => expect(screen.getByTestId('cb-tryit').dataset.runs).toBe('false'));
    expect(screen.getByTestId('cb-tryit').textContent).toMatch(/^Try it does not run this/);
    await waitFor(() =>
      expect(screen.getByTestId('cb-problems').textContent).toBe('Expected a whole number here.'),
    );
    expect(sources.check).toHaveBeenCalledWith('mc-26.3', 'summon pig', {});
  });

  it('keeps a line it cannot read as written, changed under More options', async () => {
    const { commits } = await setup('notacommand at all', testSources(), 'cb-own');
    expect(screen.getByTestId('cb-own')).toBeTruthy();
    expect(line()).toBe('notacommand at all');
    if (screen.queryByTestId('cb-raw') === null) {
      fireEvent.click(screen.getByTestId('more-options-cb-more'));
    }
    type('cb-raw', '/say hi');
    expect(commits).toEqual(['say hi']);
    expect(line()).toBe('say hi');
    expect(screen.queryByTestId('cb-own')).toBeNull();
  });

  it('says so when the version’s commands cannot be read', async () => {
    const sources: CommandSources = {
      load: async () => null,
      tryIt: async () => ({ runs: true }),
      check: vi.fn(async () => []),
    };
    const commits: string[] = [];
    render(<Harness start="" sources={sources} commits={commits} />);
    await act(async () => {});
    expect(screen.getByTestId('cb').textContent).toMatch(/cannot be read here/);
  });
});
