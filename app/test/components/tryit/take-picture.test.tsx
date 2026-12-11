// @vitest-environment happy-dom

/**
 * Try it's **Take a picture** (ADR 0152 D7; B1262): the next drawn frame copied at the canvas's
 * size and saved in `.msm/pictures/`, the toast with **Show my pictures**, the button and the K
 * key in the view.
 */

import { createMemoryFileSystem } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import {
  NO_MOD_PICTURE_TEXT,
  NO_PICTURE_TEXT,
  PICTURE_SAVED_TEXT,
  type PictureFiles,
  SHOW_PICTURES_LABEL,
  savePicture,
  TAKE_PICTURE_LABEL,
  type TakePicture,
  useTakePicture,
} from '../../../src/renderer/src/tryit/take-picture';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { fakeSession } from './tryit-fixture';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

beforeEach(() => {
  useUiStore.getState().setMessage(null);
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useTryItStore.getState().reset();
});

/** Renders the hook over a host holding a canvas of `width` by `height`. */
function harness(root: string | null, pictures: PictureFiles | null) {
  const out: { current: TakePicture | null } = { current: null };
  function Harness() {
    const host = useRef<HTMLDivElement>(null);
    out.current = useTakePicture({
      root,
      host,
      pictures,
      now: () => new Date(2026, 11, 11, 10, 0),
    });
    return (
      <div ref={host}>
        <canvas width={640} height={360} data-testid="drawn" />
      </div>
    );
  }
  render(<Harness />);
  return out;
}

describe('Take a picture', () => {
  it('saves each picture under the day and the next number', async () => {
    const day = new Date(2026, 11, 11, 9, 30);
    const files = createMemoryFileSystem();
    expect(await savePicture(files, PNG, day)).toBe('.msm/pictures/2026-12-11-1.png');
    expect(await savePicture(files, PNG, day)).toBe('.msm/pictures/2026-12-11-2.png');
    expect(await files.readFile('.msm/pictures/2026-12-11-2.png')).toEqual(PNG);
  });

  it('saves the next drawn frame at the canvas’s size and offers Show my pictures', async () => {
    const drawn: { width: number; height: number }[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return {
        drawImage: (source: HTMLCanvasElement) => {
          drawn.push({ width: this.width, height: this.height });
          expect(source.width).toBe(640);
        },
      } as unknown as CanvasRenderingContext2D;
    } as unknown as HTMLCanvasElement['getContext']);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob([PNG], { type: 'image/png' }));
    });
    const files = createMemoryFileSystem();
    const shown: string[] = [];
    const picture = harness('/projects/demo', {
      files,
      showItemInFolder: async (path) => {
        shown.push(path);
      },
    });
    act(() => picture.current?.take());
    expect(picture.current?.busy).toBe(true);
    // Nothing is copied before a frame is drawn.
    expect(drawn).toEqual([]);
    act(() => picture.current?.onFrameDrawn());
    await waitFor(() => expect(useUiStore.getState().message?.text).toBe(PICTURE_SAVED_TEXT));
    expect(drawn).toEqual([{ width: 640, height: 360 }]);
    expect(await files.readFile('.msm/pictures/2026-12-11-1.png')).toEqual(PNG);
    const action = useUiStore.getState().message?.action;
    expect(action?.label).toBe(SHOW_PICTURES_LABEL);
    action?.run();
    expect(shown).toEqual(['/projects/demo/.msm/pictures/2026-12-11-1.png']);
    await waitFor(() => expect(picture.current?.busy).toBe(false));
    // A frame drawn with no picture wanted takes none.
    act(() => picture.current?.onFrameDrawn());
    expect(drawn).toHaveLength(1);
  });

  it('says so when the canvas cannot be copied, and when no mod is open', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const picture = harness('/projects/demo', { files: createMemoryFileSystem() });
    act(() => picture.current?.take());
    act(() => picture.current?.onFrameDrawn());
    expect(useUiStore.getState().message).toMatchObject({ kind: 'error', text: NO_PICTURE_TEXT });
    cleanup();
    const none = harness(null, { files: createMemoryFileSystem() });
    act(() => none.current?.take());
    expect(useUiStore.getState().message).toMatchObject({
      kind: 'error',
      text: NO_MOD_PICTURE_TEXT,
    });
  });

  it('gives up when no frame is drawn in time', () => {
    vi.useFakeTimers();
    try {
      const picture = harness('/projects/demo', { files: createMemoryFileSystem() });
      act(() => picture.current?.take());
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(useUiStore.getState().message?.text).toBe(NO_PICTURE_TEXT);
      expect(picture.current?.busy).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is a button in Try it’s tools and the K key in the test area', async () => {
    const fake = fakeSession();
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={() => undefined}
        onTestInMinecraft={() => undefined}
        webgl={false}
        pictures={null}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    const button = screen.getByTestId('tryit-take-picture');
    expect(button.textContent).toBe(TAKE_PICTURE_LABEL);
    fireEvent.click(button);
    expect(useUiStore.getState().message?.text).toBe(NO_MOD_PICTURE_TEXT);
    useUiStore.getState().setMessage(null);
    act(() => {
      fireEvent.keyDown(screen.getByTestId('tryit-canvas'), { code: 'KeyK' });
    });
    expect(useUiStore.getState().message?.text).toBe(NO_MOD_PICTURE_TEXT);
    expect(screen.getByTestId('tryit-keys').textContent).toContain('Take a picture of the view');
  });
});
