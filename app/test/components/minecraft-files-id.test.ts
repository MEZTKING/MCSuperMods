/**
 * Start from Minecraft's … makes an id from the name given by the same rule as Add to your mod
 * (ADR 0150 D3): the copy model's own `idFromName` and `freePath` against the dialog's.
 */

import { describe, expect, it } from 'vitest';
import * as dialog from '../../src/renderer/src/components/NewElementDialog';
import * as copy from '../../src/renderer/src/minecraft-files/copy-model';

describe('the id made from a name (ADR 0150 D3)', () => {
  it('follows Add to your mod', () => {
    for (const name of ['Ruby block', '  Shiny  Bricks! ', 'already_an_id', 'Café 2/x', '']) {
      expect(copy.idFromName(name)).toBe(dialog.idFromName(name));
    }
    const taken = (path: string) => ['ruby', 'ruby_2'].includes(path);
    expect(copy.freePath('ruby', taken)).toBe(dialog.freePath('ruby', taken));
  });
});
