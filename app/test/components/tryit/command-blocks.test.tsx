// @vitest-environment happy-dom
/**
 * Command blocks in the Try it view (B744): the chip's words for a command block pointed at (its
 * kind, its command, ran or skipped this tick), the outlines of the things commands summon, and
 * the structure templates' data handed to the area.
 */
import { type CommandBlockStatus, LocalWorldSource } from '@msm/sim';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CommandBlockChip } from '../../../src/renderer/src/tryit/command-blocks/CommandBlockChip';
import {
  CHIP_COMMAND_LENGTH,
  commandBlockChip,
  templateDataOf,
  thingsOutline,
} from '../../../src/renderer/src/tryit/command-blocks/command-blocks';
import { TARGET } from './tryit-fixture';

afterEach(cleanup);

const BLOCK: CommandBlockStatus = {
  pos: { x: 1, y: 0, z: 1 },
  kind: 'repeating',
  facing: 'east',
  conditional: true,
  command: 'say hi',
  auto: true,
  successCount: 1,
  powered: false,
};

describe('the command block chip', () => {
  it('says the kind, the command and what it did this tick', () => {
    const ran = commandBlockChip({ ...BLOCK, last: { tick: 10, ran: true, success: true } }, 10);
    expect(ran).toEqual({
      title: 'Repeating command block, always active, conditional',
      command: '/say hi',
      state: 'Ran this tick (it worked)',
      now: 'ran',
    });
    const skipped = commandBlockChip(
      { ...BLOCK, last: { tick: 10, ran: false, success: false } },
      11,
    );
    expect(skipped.now).toBe('skipped');
    expect(skipped.state).toBe('Skipped this tick (the block behind it had not succeeded)');
    const old = commandBlockChip(
      { ...BLOCK, kind: 'impulse', auto: false, last: { tick: 3, ran: true, success: false } },
      15,
    );
    expect(old.title).toBe('Impulse command block, needs redstone, conditional');
    expect(old.state).toBe('Last ran 12 ticks ago');
    expect(old.now).toBe('idle');
    const fresh = commandBlockChip({ ...BLOCK, kind: 'chain', command: '' }, 0);
    expect([fresh.command, fresh.state]).toEqual(['No command', 'Not run yet']);
    const long = commandBlockChip({ ...BLOCK, command: 'x'.repeat(200) }, 0);
    expect(long.command).toHaveLength(CHIP_COMMAND_LENGTH);
    expect(long.command.endsWith('…')).toBe(true);
  });

  it('lights while the block runs and dims while it is skipped', () => {
    render(
      <CommandBlockChip
        chip={commandBlockChip({ ...BLOCK, last: { tick: 4, ran: true, success: true } }, 4)}
      />,
    );
    const chip = screen.getByTestId('tryit-command-block');
    expect(chip.dataset.now).toBe('ran');
    expect(chip.textContent).toContain('/say hi');
    expect(chip.className).toContain('border-accent');
  });

  it('reads a real area: a block set by a command, run once it is powered', () => {
    const vanilla = new Map([
      [
        'minecraft:command_block',
        JSON.stringify({
          variants: { 'conditional=false,facing=north': {}, 'conditional=false,facing=up': {} },
        }),
      ],
    ]);
    const source = new LocalWorldSource({
      files: new Map(),
      target: TARGET as never,
      vanillaBlockstates: vanilla,
    });
    source.chat('/setblock 2 0 2 minecraft:command_block[facing=up]{Command:"say hi",auto:1b}');
    source.tick();
    const status = source.commandBlockAt({ x: 2, y: 0, z: 2 });
    expect(status).toBeDefined();
    const chip = commandBlockChip(status as CommandBlockStatus, source.ticksRun);
    expect(chip.title).toBe('Impulse command block, always active');
    expect(chip.state).toBe('Ran this tick (it worked)');
  });
});

describe('things and templates', () => {
  it('outlines the summoned things at the area corner', () => {
    expect(thingsOutline([])).toBeNull();
    const outline = thingsOutline([
      { id: 1_000_000, type: 'minecraft:interaction', look: 'box', box: [1, 0, 1, 2, 2, 2] },
    ]);
    expect(outline).toEqual({ pos: { x: 0, y: 0, z: 0 }, boxes: [[1, 0, 1, 2, 2, 2]] });
  });

  it('hands over the structure templates data by id', () => {
    const data = { size: [1, 1, 1], palette: [], blocks: [], block_entities: [] };
    const templates = templateDataOf({
      namespaces: [
        {
          elements: [
            { id: 'fx:room', kind: 'minecraft:structure_template', data },
            { id: 'fx:other', kind: 'minecraft:function', data: {} },
          ],
        },
      ],
    });
    expect([...templates.keys()]).toEqual(['fx:room']);
    expect(templates.get('fx:room')).toBe(data);
    expect(templateDataOf(null).size).toBe(0);
  });
});
