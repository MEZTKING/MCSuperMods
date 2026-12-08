/**
 * The command palette's Bigger, Smaller and Normal size (B1062): the View menu's steps, stored
 * through `settings:set` as Settings > Looks > Size of everything stores them.
 */

import { describe, expect, it, vi } from 'vitest';
import { changeSize } from '../../src/renderer/src/commands/size-commands';
import type { LooksSize } from '../../src/shared/platform';

function settingsAt(size: LooksSize | undefined) {
  return {
    get: vi.fn(async () => (size === undefined ? {} : { looks: { size } })),
    set: vi.fn(async () => {}),
  };
}

describe('the palette size commands (ADR 0143 D11)', () => {
  it('steps from a fixed size and stores it', async () => {
    const settings = settingsAt(110);
    await changeSize(settings, 'bigger', 1000);
    expect(settings.set).toHaveBeenCalledWith({ looks: { size: 125 } });
    const smaller = settingsAt(110);
    await changeSize(smaller, 'smaller', 1000);
    expect(smaller.set).toHaveBeenCalledWith({ looks: { size: 100 } });
  });

  it('steps from the size Automatic stands for on this window', async () => {
    const narrow = settingsAt('auto');
    await changeSize(narrow, 'bigger', 1920);
    expect(narrow.set).toHaveBeenCalledWith({ looks: { size: 110 } });
    const wide = settingsAt(undefined);
    await changeSize(wide, 'bigger', 2560);
    expect(wide.set).toHaveBeenCalledWith({ looks: { size: 125 } });
  });

  it('stores nothing at the ends, and Normal size is Automatic again', async () => {
    const biggest = settingsAt(150);
    await changeSize(biggest, 'bigger', 1000);
    expect(biggest.set).not.toHaveBeenCalled();
    const fixed = settingsAt(90);
    await changeSize(fixed, 'normal', 1000);
    expect(fixed.set).toHaveBeenCalledWith({ looks: { size: 'auto' } });
    const auto = settingsAt('auto');
    await changeSize(auto, 'normal', 1000);
    expect(auto.set).not.toHaveBeenCalled();
  });
});
