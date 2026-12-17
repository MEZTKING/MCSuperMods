// @vitest-environment happy-dom
/**
 * Working together in the palette (ADR 0162 D1, D12; brief B1484): **Work together…**, **Join a
 * mod…**, **Who is here** and **Stop sharing** as built-in commands with their words, and the
 * panel's door, which makes the window's one controller and keeps it where the palette's **Stop
 * sharing** reaches it. The panel itself is tested in `together-panel.test.tsx`.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUILT_IN_COMMANDS,
  paletteCommands,
} from '../../src/renderer/src/commands/built-in-commands';
import { TogetherController } from '../../src/renderer/src/components/together/controller';
import TogetherDoor from '../../src/renderer/src/components/together/door';
import { TOGETHER_WORDS } from '../../src/renderer/src/components/together/words';

afterEach(() => {
  cleanup();
});

const TOGETHER = ['workTogether', 'joinMod', 'whoIsHere', 'stopSharing'] as const;

describe('the palette', () => {
  it('has the four commands, titled as the File menu and the panel say', () => {
    expect(BUILT_IN_COMMANDS.workTogether.title).toBe('Work together…');
    expect(BUILT_IN_COMMANDS.joinMod.title).toBe(TOGETHER_WORDS.join);
    expect(BUILT_IN_COMMANDS.whoIsHere.title).toBe('Who is here');
    expect(BUILT_IN_COMMANDS.stopSharing.title).toBe(TOGETHER_WORDS.stop);
    const menu = readFileSync(join(__dirname, '../../src/main/menu.ts'), 'utf8');
    expect(menu).toContain(`label: '${BUILT_IN_COMMANDS.workTogether.title}'`);
    expect(menu).toContain(`label: '${BUILT_IN_COMMANDS.joinMod.title}'`);
  });

  it('lists only the commands the window offers now', () => {
    const run = vi.fn();
    const options = { modKey: 'Ctrl', onError: vi.fn() };
    const notShared = paletteCommands(
      { workTogether: run, joinMod: run, whoIsHere: null, stopSharing: null },
      [],
      options,
    ).map((command) => command.id);
    expect(notShared).toEqual(['workTogether', 'joinMod']);
    const hosting = paletteCommands(
      { workTogether: run, joinMod: null, whoIsHere: run, stopSharing: run },
      [],
      options,
    ).map((command) => command.id);
    expect(hosting).toEqual(['workTogether', 'whoIsHere', 'stopSharing']);
  });

  it('offers them in App while the mod is shared, Stop sharing to the host only', () => {
    const app = readFileSync(join(__dirname, '../../src/renderer/src/App.tsx'), 'utf8');
    for (const id of TOGETHER) expect(app).toContain(`    ${id}:`);
    expect(app).toMatch(/whoIsHere: togetherLine === null \? null/);
    expect(app).toMatch(
      /session\.together\?\.role === 'host'\s+\? \(\) => void togetherControl\.current\?\.stopSharing\(\)/,
    );
    expect(app).toContain('made={togetherControl}');
  });
});

describe('the door', () => {
  function session() {
    return {
      snapshot: { project: null },
      shareTogether: vi.fn(),
      stopTogether: vi.fn(),
    } as never;
  }
  const bridge = {
    app: { info: vi.fn(async () => ({ version: '9.9.0' })) },
    together: {
      settings: vi.fn(async () => ({
        name: '',
        stun: 'none',
        stunDefault: 'stun:example.invalid',
        relay: null,
        relayPassword: { set: false, encryptionAvailable: true },
      })),
    },
  } as never;

  it('makes one controller and keeps it for the palette, across draws', () => {
    const made: { current: TogetherController | undefined } = { current: undefined };
    const props = {
      made,
      session: session(),
      bridge,
      open: false,
      start: 'share' as const,
      onOpenChange: vi.fn(),
      onStatus: vi.fn(),
    };
    const { rerender } = render(<TogetherDoor {...props} />);
    const first = made.current;
    expect(first).toBeInstanceOf(TogetherController);
    rerender(<TogetherDoor {...props} open />);
    expect(made.current).toBe(first);
  });

  it('keeps a controller it is given', () => {
    const made: { current: TogetherController | undefined } = { current: undefined };
    const given = new TogetherController({
      session: session(),
      platform: (bridge as { together: never }).together,
      appVersion: async () => '9.9.0',
    });
    render(
      <TogetherDoor
        made={made}
        controller={given}
        session={session()}
        bridge={bridge}
        open={false}
        start="share"
        onOpenChange={vi.fn()}
        onStatus={vi.fn()}
      />,
    );
    expect(made.current).toBe(given);
  });
});
