// @vitest-environment happy-dom

/**
 * B1227: the words' live view draws Minecraft's line and the user's in the game's default font,
 * read from the user's game (here MSM's own stand-in font and glyph sheet at Minecraft's paths),
 * and follows an edit in the same commit; the time from an edit to the drawn line is logged. The
 * 2D context is a fake that records the drawing.
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { shadowColour } from '../../../../../src/renderer/src/liveviews/looks/words/game-text';
import WordsView from '../../../../../src/renderer/src/liveviews/looks/words/WordsView';
import { spikeSheet } from '../font/fixtures';

const drawn: { canvas: HTMLCanvasElement; name: string }[] = [];

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    const record = (name: string) => () => drawn.push({ canvas: this, name });
    return {
      imageSmoothingEnabled: true,
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textBaseline: 'alphabetic',
      clearRect: record('clearRect'),
      fillRect: record('fillRect'),
      strokeRect: record('strokeRect'),
      fillText: record('fillText'),
      drawImage: record('drawImage'),
      putImageData: record('putImageData'),
    } as never;
  });
});

afterAll(() => vi.restoreAllMocks());
afterEach(() => {
  cleanup();
  drawn.length = 0;
});

/** MSM's own stand-in of the default font and its sheet, at Minecraft's paths. */
const FILES: Readonly<Record<string, Uint8Array>> = {
  'assets/minecraft/font/default.json': new TextEncoder().encode(
    JSON.stringify({
      providers: [
        { type: 'bitmap', file: 'minecraft:font/test.png', chars: ['ABCD', 'EFGH'], ascent: 7 },
      ],
    }),
  ),
  'assets/minecraft/textures/font/test.png': spikeSheet(),
};

const SOURCES = {
  project: null,
  vanillaAssets: { readAsset: async (path: string) => FILES[path] ?? null },
};

describe('the words view (B1227)', () => {
  it("draws Minecraft's line and yours in the game's font, and follows an edit at once", async () => {
    const view = render(
      <WordsView sources={SOURCES} name="Test, a block" minecraft="ABC" yours="ABCH" />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('words-yours').getAttribute('data-drawn')).toBe('yes'),
    );
    expect(screen.getByTestId('words-minecraft').getAttribute('data-drawn')).toBe('yes');
    expect(screen.getByTestId('words-width').textContent).toMatch(/Minecraft's \d+\./);
    const before = drawn.length;
    const start = performance.now();
    view.rerender(
      <WordsView sources={SOURCES} name="Test, a block" minecraft="ABC" yours="ABCHEF" />,
    );
    const took = performance.now() - start;
    console.info(`B1227 words view: an edit drawn in ${took.toFixed(1)} ms`);
    expect(drawn.length).toBeGreaterThan(before);
    expect(took).toBeLessThan(150);
    expect(Number(screen.getByTestId('words-yours').getAttribute('data-width'))).toBeGreaterThan(
      Number(screen.getByTestId('words-minecraft').getAttribute('data-width')),
    );
  });

  it('shows the text in the app letters while the font cannot be read', async () => {
    render(
      <WordsView
        sources={{ project: null, vanillaAssets: null }}
        name="Test"
        minecraft="Stone"
        yours={null}
        onSetup={() => {}}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('live-view-set-up')).toBeTruthy());
    expect(screen.getByTestId('words-yours').getAttribute('data-drawn')).toBe('no');
    expect(screen.getByTestId('words-yours').textContent).toBe('Stone');
  });

  it("gives the shadow a quarter of the colour's brightness, as the game does", () => {
    expect(shadowColour('#ffff00')).toBe('#3f3f00');
    expect(shadowColour('#ffffff')).toBe('#3f3f3f');
  });
});
