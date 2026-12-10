/**
 * A line of text drawn in Minecraft's own default font (ADR 0150 D5; B1227), with the font view's
 * drawing of ADR 0121 (`../font/`): the font `minecraft:default` read from the user's own game (or
 * the project's change of it) and made ready once, each line laid out and drawn at a GUI scale in
 * a colour, with the game's text shadow (the colour at a quarter of its brightness, one pixel down
 * and to the right). Used by the words view and the splash list.
 *
 * Drawing a line is done in the same commit as its edit (no wait): only reading the font waits,
 * once a project and version.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/plugin-api';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { VanillaSoundReader } from '../../../audio/vanilla-sounds';
import type { VanillaAssetReader } from '../../../preview/model-chain';
import { drawLine, type LineContext, lineCanvasSize } from '../font/draw';
import { fontSourcesOf, glyphFinder } from '../font/FontView';
import { type LineLayout, layoutLine } from '../font/layout';
import type { BitmapReady, ProviderEntry, ResolvedFont } from '../font/providers';
import { resolveFont } from '../font/providers';
import { type UnihexGlyph, unihexGlyph } from '../font/unihex';
import { sharedUnihexClient } from '../font/unihex-client';

/** The font the game draws most text in. */
export const DEFAULT_FONT_ID = 'minecraft:default';

/** Where the font's files are read from. */
export interface GameTextSources {
  /** The project (its own change of the default font is used when it has one). */
  readonly project: Project | null;
  /** A project file by its path (`assets/<ns>/...`). */
  readonly readProject?: ((path: string) => Promise<Uint8Array | null>) | undefined;
  /** Minecraft's files from the jar's cache; `null` when the Minecraft folder is not set up. */
  readonly vanillaAssets: VanillaAssetReader | null;
  /** The asset store (the unifont files). */
  readonly sounds?: VanillaSoundReader | null | undefined;
}

/** The game's default font made ready, with its unifont glyphs read as lines need them. */
export interface GameFont {
  readonly font: ResolvedFont;
}

/** A stand-in element for the font sources: the project's own default font when it changes it. */
function fontElementOf(project: Project | null): Element {
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements) {
      if (element.kind === 'minecraft:font' && element.id === DEFAULT_FONT_ID) return element;
    }
  }
  return { id: DEFAULT_FONT_ID, kind: 'minecraft:font', data: null } as unknown as Element;
}

/** The default font resolved over `sources`, or `null` while it is read. */
export function useGameFont(sources: GameTextSources): ResolvedFont | null {
  const { project, readProject, vanillaAssets, sounds } = sources;
  const element = useMemo(() => fontElementOf(project), [project]);
  const [font, setFont] = useState<ResolvedFont | null>(null);
  useEffect(() => {
    let live = true;
    const own = element.data !== null;
    const fontSources = fontSourcesOf(project ?? emptyProject(), element, {
      readProject,
      vanillaAssets,
      sounds,
    });
    // Without the project's own change, the font is Minecraft's file (read through the jar).
    const read = own
      ? resolveFont(element.data as never, element.id, fontSources)
      : readDefault(fontSources);
    void read.then(
      (found) => {
        if (live) setFont(found);
      },
      () => {
        if (live) setFont({ entries: [], needsSetUp: false });
      },
    );
    return () => {
      live = false;
    };
  }, [project, element, readProject, vanillaAssets, sounds]);
  return font;
}

function emptyProject(): Project {
  return {
    formatVersion: 1,
    name: '',
    namespaces: [],
    targets: [],
    plugins: [],
    settings: {},
  } as unknown as Project;
}

/** Minecraft's default font: its file read from the jar, then made ready. */
async function readDefault(sources: Parameters<typeof resolveFont>[2]): Promise<ResolvedFont> {
  const bytes = (await sources.readJar?.('assets/minecraft/font/default.json')) ?? null;
  if (bytes === null) return { entries: [], needsSetUp: sources.readJar === undefined };
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { entries: [], needsSetUp: false };
  }
  return resolveFont(json as never, '', sources);
}

/** The unifont glyphs of `text` (only when the font has a unifont provider). */
export function useUnifont(
  font: ResolvedFont | null,
  text: string,
): ReadonlyMap<number, ReadonlyMap<number, UnihexGlyph>> {
  const [glyphs, setGlyphs] = useState<ReadonlyMap<number, ReadonlyMap<number, UnihexGlyph>>>(
    () => new Map(),
  );
  useEffect(() => {
    const wanted = (font?.entries ?? [])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.ready?.type === 'unihex');
    // Plain ASCII is in the font's pictures; the unifont is asked only for other letters.
    if (wanted.length === 0 || /^[\x20-\x7e]*$/.test(text)) {
      setGlyphs(new Map());
      return;
    }
    let live = true;
    const codePoints = Array.from(new Set(Array.from(text, (char) => char.codePointAt(0) ?? 0)));
    void (async () => {
      const found = new Map<number, Map<number, UnihexGlyph>>();
      for (const { entry, index } of wanted) {
        const ready = entry.ready;
        if (ready?.type !== 'unihex') continue;
        const answer = await sharedUnihexClient().glyphs(ready.file, ready.read, codePoints);
        if (!live || answer === null) return;
        if (!answer.ok) continue;
        const made = new Map<number, UnihexGlyph>();
        for (const [codePoint, hex] of answer.glyphs) {
          made.set(codePoint, unihexGlyph(codePoint, hex, ready.overrides));
        }
        found.set(index, made);
      }
      if (live) setGlyphs(found);
    })();
    return () => {
      live = false;
    };
  }, [font, text]);
  return glyphs;
}

/** Lays out `text` in `font` (missing letters as the marked box). */
export function layoutGameText(
  font: ResolvedFont,
  text: string,
  unifont: ReadonlyMap<number, ReadonlyMap<number, UnihexGlyph>>,
): LineLayout {
  return layoutLine(text, glyphFinder(font.entries, unifont));
}

/** The shadow's colour: the text's at a quarter of its brightness, as the game draws it. */
export function shadowColour(colour: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(colour);
  if (match === null) return '#3f3f3f';
  const value = Number.parseInt(match[1] as string, 16);
  const quarter = (shift: number) => (((value >> shift) & 0xff) >> 2).toString(16).padStart(2, '0');
  return `#${quarter(16)}${quarter(8)}${quarter(0)}`;
}

const sheets = new WeakMap<object, HTMLCanvasElement | null>();

/** A bitmap provider's picture as a canvas (made once per picture). */
function sheetCanvas(ready: BitmapReady): CanvasImageSource | null {
  if (sheets.has(ready.sheet)) return sheets.get(ready.sheet) ?? null;
  const canvas = document.createElement('canvas');
  canvas.width = ready.sheet.width;
  canvas.height = ready.sheet.height;
  const context = canvas.getContext('2d');
  if (context !== null && typeof ImageData !== 'undefined') {
    context.putImageData(
      new ImageData(new Uint8ClampedArray(ready.sheet.data), ready.sheet.width, ready.sheet.height),
      0,
      0,
    );
  }
  const made = context === null ? null : canvas;
  sheets.set(ready.sheet, made);
  return made;
}

/** Draws `layout` white on a canvas of its own, then gives it `colour` (`source-in`). */
function tinted(
  layout: LineLayout,
  entries: readonly ProviderEntry[],
  scale: number,
  colour: string,
): HTMLCanvasElement | null {
  const size = lineCanvasSize(layout.width, scale);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (context === null) return null;
  drawLine(context as unknown as LineContext, layout, entries, scale, sheetCanvas);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = colour;
  context.fillRect(0, 0, size.width, size.height);
  return canvas;
}

/**
 * Draws a line on `context` at `scale` in `colour`, with the game's shadow when `shadow`: the
 * shadow first, one GUI pixel down and to the right, then the text.
 */
export function drawGameText(
  context: CanvasRenderingContext2D,
  layout: LineLayout,
  entries: readonly ProviderEntry[],
  scale: number,
  colour: string,
  shadow: boolean,
): void {
  const size = lineCanvasSize(layout.width + 1, scale);
  context.clearRect(0, 0, size.width, size.height + scale);
  context.imageSmoothingEnabled = false;
  if (shadow) {
    const dark = tinted(layout, entries, scale, shadowColour(colour));
    if (dark !== null) context.drawImage(dark, scale, scale);
  }
  const light = tinted(layout, entries, scale, colour);
  if (light !== null) context.drawImage(light, 0, 0);
}

/** Props of {@link GameTextLine}. */
export interface GameTextLineProps {
  readonly font: ResolvedFont | null;
  readonly text: string;
  readonly scale: number;
  /** `#rrggbb`; white by default. */
  readonly colour?: string;
  readonly shadow?: boolean;
  readonly label: string;
  readonly testId: string;
}

/**
 * One line in the game's font on a canvas, drawn in the commit of the edit; while the font is not
 * ready (or cannot be read), the text in the app's own letters.
 */
export function GameTextLine(props: GameTextLineProps) {
  const { font, text, scale, colour = '#ffffff', shadow = true, label, testId } = props;
  const unifont = useUnifont(font, text);
  const layout = useMemo(
    () => (font === null || font.entries.length === 0 ? null : layoutGameText(font, text, unifont)),
    [font, text, unifont],
  );
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (layout === null || font === null) return;
    const context = ref.current?.getContext('2d') ?? null;
    if (context === null) return;
    drawGameText(context, layout, font.entries, scale, colour, shadow);
  }, [layout, font, scale, colour, shadow]);
  if (layout === null) {
    return (
      <span
        data-testid={testId}
        data-drawn="no"
        className="rounded px-1 font-mono text-sm [overflow-wrap:anywhere]"
        style={{ color: colour, backgroundColor: '#1f1f1f' }}
      >
        {text}
      </span>
    );
  }
  const size = lineCanvasSize(layout.width + 1, scale);
  return (
    <div className="max-w-full overflow-x-auto">
      <canvas
        ref={ref}
        data-testid={testId}
        data-drawn="yes"
        data-width={layout.width}
        data-missing={layout.missing.length}
        width={size.width}
        height={size.height + scale}
        aria-label={`${label}: ${text}`}
        style={{ width: size.width, height: size.height + scale, backgroundColor: '#1f1f1f' }}
        className="block rounded"
      />
    </div>
  );
}
