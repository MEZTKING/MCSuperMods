/**
 * Try it's **Take a picture** (ADR 0152 D7; B1262): the view as it is drawn, at the canvas's
 * own size, saved as a PNG into the open mod's `.msm/pictures/<yyyy>-<mm>-<dd>-<n>.png` (MSM's
 * own folder, never exported), for Publish to Modrinth's gallery.
 *
 * The WebGL canvas keeps no drawn picture between frames, so the view asks for the next frame
 * and copies the canvas in its `onFrameDrawn`, before the frame is shown ({@link copyCanvas}).
 * Part of Try it's lazy chunk, never first paint.
 *
 * @packageDocumentation
 */

import type { ProjectFileSystem } from '@msm/core';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { MsmBridge } from '../../../shared/platform';
import { nextTryItPictureName, PICTURES_FOLDER } from '../publish/picture-names';
import { useUiStore } from '../store/ui-store';

/** The key that takes a picture in the test area (`KeyboardEvent.code`). */
export const TAKE_PICTURE_CODE = 'KeyK';

/** The words of the button. */
export const TAKE_PICTURE_LABEL = 'Take a picture';

/** The toast after a picture was saved, and its button. */
export const PICTURE_SAVED_TEXT =
  'Picture saved in your mod’s pictures. Publish to Modrinth can use it.';
export const SHOW_PICTURES_LABEL = 'Show my pictures';

/** What went wrong, in words. */
export const NO_PICTURE_TEXT = 'Try it could not take a picture just now. Try again.';
export const PICTURE_NOT_SAVED_TEXT = 'The picture could not be saved in your mod’s folder.';
export const NO_MOD_PICTURE_TEXT = 'Open a mod first: pictures are saved in its folder.';

/** How long the view waits for a frame before it gives up. */
export const PICTURE_WAIT_MS = 2000;

/**
 * A copy of `canvas` as it is drawn now (call it in the same frame it was drawn), on a 2D
 * canvas of the same size; `null` when the canvas has no size or cannot be copied.
 */
export function copyCanvas(canvas: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (canvas === null || canvas.width === 0 || canvas.height === 0) return null;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext('2d');
  if (context === null) return null;
  context.drawImage(canvas, 0, 0);
  return copy;
}

/** A canvas's picture as PNG bytes. */
export function canvasPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error(NO_PICTURE_TEXT));
        return;
      }
      blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject);
    }, 'image/png');
  });
}

/**
 * Saves `png` as the next picture of the day `now` in `.msm/pictures/`; answers its path in the
 * mod's folder (`.msm/pictures/2026-12-11-3.png`).
 */
export async function savePicture(
  files: Pick<ProjectFileSystem, 'exists' | 'readDir' | 'mkdirp' | 'writeFile'>,
  png: Uint8Array,
  now: Date = new Date(),
): Promise<string> {
  await files.mkdirp(PICTURES_FOLDER);
  const names = (await files.readDir(PICTURES_FOLDER)).map((entry) => entry.name);
  const path = `${PICTURES_FOLDER}/${nextTryItPictureName(now, names)}`;
  await files.writeFile(path, png);
  return path;
}

/** `relative` (with `/`) inside the folder `root`, with the root's own separator. */
export function inModFolder(root: string, relative: string): string {
  const separator = root.includes('\\') && !root.includes('/') ? '\\' : '/';
  const trimmed = root.endsWith(separator) ? root.slice(0, -1) : root;
  return `${trimmed}${separator}${relative.split('/').join(separator)}`;
}

/** Where **Take a picture** saves, and how **Show my pictures** shows a file. */
export interface PictureFiles {
  readonly files: Pick<ProjectFileSystem, 'exists' | 'readDir' | 'mkdirp' | 'writeFile'>;
  showItemInFolder?(path: string): Promise<void>;
}

/** The preload's project files and shell, or `null` without a bridge (tests). */
export function bridgePictureFiles(): PictureFiles | null {
  const msm = (globalThis as { msm?: MsmBridge }).msm;
  if (msm?.fs === undefined) return null;
  const fs = msm.fs;
  return {
    files: {
      exists: (path) => fs.exists(path),
      readDir: (path) => fs.readDir(path),
      mkdirp: (path) => fs.mkdirp(path),
      writeFile: (path, data) => fs.writeFile(path, data),
    },
    showItemInFolder: (path) => msm.shell.showItemInFolder(path),
  };
}

/** What {@link useTakePicture} gives the view. */
export interface TakePicture {
  /** Asks for the next drawn frame and saves it. */
  take(): void;
  /** The canvas's `onFrameDrawn`: copies the frame when a picture is wanted. */
  onFrameDrawn(): void;
  /** Whether a picture is being taken or saved. */
  busy: boolean;
}

/**
 * Try it's **Take a picture**: {@link TakePicture.take} waits for the next frame the canvas
 * draws (at most {@link PICTURE_WAIT_MS}), copies the canvas inside `host` at its size, saves it
 * with {@link savePicture} and says so in a toast with **Show my pictures**.
 */
export function useTakePicture(options: {
  root: string | null;
  host: RefObject<HTMLElement | null>;
  pictures: PictureFiles | null;
  now?: () => Date;
}): TakePicture {
  const { root, host, pictures } = options;
  const now = options.now ?? (() => new Date());
  const wanted = useRef<{ timer: ReturnType<typeof setTimeout> } | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef({ root, pictures, now });
  latest.current = { root, pictures, now };

  useEffect(
    () => () => {
      if (wanted.current !== null) clearTimeout(wanted.current.timer);
      wanted.current = null;
    },
    [],
  );

  const say = (kind: 'info' | 'error', text: string, action?: { label: string; run(): void }) =>
    useUiStore.getState().setMessage({ kind, text, ...(action === undefined ? {} : { action }) });

  const take = useCallback(() => {
    if (wanted.current !== null) return;
    if (latest.current.root === null || latest.current.pictures === null) {
      say('error', NO_MOD_PICTURE_TEXT);
      return;
    }
    setBusy(true);
    wanted.current = {
      timer: setTimeout(() => {
        wanted.current = null;
        setBusy(false);
        say('error', NO_PICTURE_TEXT);
      }, PICTURE_WAIT_MS),
    };
  }, []);

  const onFrameDrawn = useCallback(() => {
    const pending = wanted.current;
    if (pending === null) return;
    wanted.current = null;
    clearTimeout(pending.timer);
    const copy = copyCanvas(host.current?.querySelector('canvas') ?? null);
    const { root: at, pictures: to, now: clock } = latest.current;
    if (copy === null || at === null || to === null) {
      setBusy(false);
      say('error', NO_PICTURE_TEXT);
      return;
    }
    void canvasPng(copy)
      .then((png) => savePicture(to.files, png, clock()))
      .then(
        (path) => {
          const show = to.showItemInFolder;
          say(
            'info',
            PICTURE_SAVED_TEXT,
            show === undefined
              ? undefined
              : {
                  label: SHOW_PICTURES_LABEL,
                  run: () => {
                    show(inModFolder(at, path)).catch(() => undefined);
                  },
                },
          );
        },
        () => say('error', PICTURE_NOT_SAVED_TEXT),
      )
      .finally(() => setBusy(false));
  }, [host]);

  return { take, onFrameDrawn, busy };
}
