// @vitest-environment happy-dom
/**
 * **Use software drawing** under the no-WebGL message and **Draw without the graphics card** in
 * Settings > Looks (ADR 0147 D15 as amended by A14, B1159).
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SoftwareDrawingOffer, {
  SOFTWARE_DRAWING_SENTENCE,
} from '../../src/renderer/src/preview/SoftwareDrawingOffer';
import { SoftwareDrawing } from '../../src/renderer/src/themes/SoftwareDrawing';
import { TryItScene, type TryItSceneProps } from '../../src/renderer/src/tryit/render/TryItScene';
import type { DrawingBridge, DrawingStatus } from '../../src/shared/drawing';

function fakeDrawing(status: DrawingStatus) {
  return {
    status: vi.fn(async () => status),
    setSoftwareDrawing: vi.fn(async (_on: boolean) => {}),
  } satisfies DrawingBridge;
}

afterEach(() => {
  cleanup();
  delete (globalThis as { msm?: unknown }).msm;
});

describe('Use software drawing', () => {
  it('asks main to save the setting and restart', async () => {
    const drawing = fakeDrawing({ softwareDrawing: false, drawing: 'blocked' });
    render(<SoftwareDrawingOffer drawing={drawing} />);
    const button = await screen.findByRole('button', { name: 'Use software drawing' });
    expect(screen.getByText(SOFTWARE_DRAWING_SENTENCE)).toBeTruthy();
    expect(SOFTWARE_DRAWING_SENTENCE).toBe(
      'Slower, but every preview works. MCSuperMods restarts.',
    );
    await userEvent.click(button);
    expect(drawing.setSoftwareDrawing).toHaveBeenCalledWith(true);
  });

  it('says so when it could not save', async () => {
    const drawing = fakeDrawing({ softwareDrawing: false, drawing: 'blocked' });
    drawing.setSoftwareDrawing.mockRejectedValueOnce(new Error('disk full'));
    render(<SoftwareDrawingOffer drawing={drawing} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Use software drawing' }));
    expect((await screen.findByRole('alert')).textContent).toContain('did not restart');
  });

  it('offers no restart when software drawing is already on', async () => {
    const drawing = fakeDrawing({ softwareDrawing: true, drawing: 'blocked' });
    render(<SoftwareDrawingOffer drawing={drawing} />);
    expect((await screen.findByTestId('software-drawing-on')).textContent).toContain(
      'WebGL still could not start',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows nothing without the bridge', () => {
    const { container } = render(<SoftwareDrawingOffer drawing={null} />);
    expect(container.textContent).toBe('');
  });

  it('comes under the no-WebGL message of Try it from the window bridge', async () => {
    const drawing = fakeDrawing({ softwareDrawing: false, drawing: 'blocked' });
    (globalThis as { msm?: unknown }).msm = { drawing };
    const props = { webgl: false } as unknown as TryItSceneProps;
    render(<TryItScene {...props} />);
    expect(screen.getByRole('alert').textContent).toBe('Preview unavailable: WebGL is disabled.');
    await userEvent.click(await screen.findByRole('button', { name: 'Use software drawing' }));
    expect(drawing.setSoftwareDrawing).toHaveBeenCalledWith(true);
  });
});

describe('Draw without the graphics card', () => {
  it('shows the setting and which drawing is in use', async () => {
    const drawing = fakeDrawing({ softwareDrawing: true, drawing: 'software' });
    render(<SoftwareDrawing drawing={drawing} />);
    expect((await screen.findByTestId('settings-drawing-in-use')).textContent).toBe(
      'In use now: software drawing.',
    );
    const toggle = screen.getByRole('checkbox', { name: 'Draw without the graphics card' });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    await userEvent.click(toggle);
    expect(drawing.setSoftwareDrawing).toHaveBeenCalledWith(false);
    expect((toggle as HTMLInputElement).disabled).toBe(true);
  });

  it.each([
    ['graphics-card', 'In use now: the graphics card.'],
    ['software-blocked', 'In use now: software drawing (the graphics card is blocked).'],
    ['blocked', 'In use now: WebGL is blocked.'],
  ] as const)('words %s', async (kind, words) => {
    render(<SoftwareDrawing drawing={fakeDrawing({ softwareDrawing: false, drawing: kind })} />);
    await waitFor(() =>
      expect(screen.getByTestId('settings-drawing-in-use').textContent).toBe(words),
    );
  });

  it('says nothing of the drawing before main knows', async () => {
    const drawing = fakeDrawing({ softwareDrawing: false, drawing: 'unknown' });
    render(<SoftwareDrawing drawing={drawing} />);
    await waitFor(() => expect(drawing.status).toHaveBeenCalled());
    expect(screen.queryByTestId('settings-drawing-in-use')).toBeNull();
  });
});
