/**
 * The contact sheet of every card picture (B1053): one block per screen, a heading per row
 * group, the stills at 240 by 150 eight to a line, each with its title and its lead slot and
 * colours under it, in the art-quality tool's pixel font. Icon cards are a plain box marked
 * "icon". Pure apart from the PNG encoder (Node's zlib).
 *
 * @packageDocumentation
 */

import {
  type Breach,
  CARD_STILL,
  type DrawnCard,
  SCREEN_TITLES,
  type Screen,
  type ScreenCard,
} from '../../app/test/components/ui/card-pictures-model.ts';
import { type Canvas, drawText } from '../art-quality/font.ts';
import { encodeSheet } from '../art-quality/sheet.ts';

const COLUMNS = 8;
const MARGIN = 16;
const GAP = 12;
const TEXT = 2;
const LINE = 7 * TEXT;
const CELL_W = CARD_STILL.width;
const CELL_H = CARD_STILL.height + 3 * LINE + 6;
const SCREEN_HEAD = 9 * 3 + 16;
const ROW_HEAD = LINE + 10;
const GROUND: readonly [number, number, number] = [228, 228, 232];
const INK: readonly [number, number, number] = [30, 30, 38];
const FAINT: readonly [number, number, number] = [96, 96, 108];
const ALARM: readonly [number, number, number] = [190, 30, 30];
const ICON: readonly [number, number, number] = [170, 170, 180];

/** One screen's rows with every card and its drawn still (absent for an icon card). */
export interface SheetScreen {
  readonly screen: Screen;
  readonly drawn: ReadonlyMap<string, DrawnCard>;
}

/** The text of a card's lead line. */
function leadText(card: DrawnCard | undefined): string {
  if (card === undefined) return 'icon';
  const look = card.lead.look ?? card.candidates.find((one) => one.lead.look)?.lead.look;
  if (look === undefined) return 'example pictures';
  const hex = (rgb: readonly number[]) =>
    `#${rgb.map((one) => one.toString(16).padStart(2, '0')).join('')}`;
  const words = `${look.recipe} ${hex(look.colour)}${look.accent === undefined ? '' : ` ${hex(look.accent)}`}`;
  return card.source === 'example' ? `example (${words})` : words;
}

/** Cuts `text` to `chars` characters. */
const cut = (text: string, chars: number): string =>
  text.length <= chars ? text : `${text.slice(0, chars - 1)}~`;

function fill(
  canvas: Canvas,
  x: number,
  y: number,
  w: number,
  h: number,
  rgb: readonly number[],
): void {
  for (let py = y; py < y + h && py < canvas.height; py += 1) {
    for (let px = x; px < x + w && px < canvas.width; px += 1) {
      const o = (py * canvas.width + px) * 4;
      canvas.data[o] = rgb[0] ?? 0;
      canvas.data[o + 1] = rgb[1] ?? 0;
      canvas.data[o + 2] = rgb[2] ?? 0;
      canvas.data[o + 3] = 255;
    }
  }
}

function blit(canvas: Canvas, card: DrawnCard, x: number, y: number): void {
  const { image } = card;
  for (let py = 0; py < image.height; py += 1) {
    const from = py * image.width * 4;
    const to = ((y + py) * canvas.width + x) * 4;
    canvas.data.set(image.data.subarray(from, from + image.width * 4), to);
  }
}

/** The sheet's height for `screens`. */
function heightOf(screens: readonly SheetScreen[], breachLines: number): number {
  let h = MARGIN;
  for (const { screen } of screens) {
    h += SCREEN_HEAD;
    for (const row of screen.rows) {
      h += ROW_HEAD + Math.ceil(row.cards.length / COLUMNS) * (CELL_H + GAP);
    }
  }
  return h + MARGIN + (breachLines + 1) * (LINE + 4);
}

/** Draws the contact sheet; cards named in a breach get a red line under their still. */
export function drawSheet(
  screens: readonly SheetScreen[],
  breaches: readonly Breach[],
  title: string,
): Uint8Array {
  const width = MARGIN * 2 + COLUMNS * CELL_W + (COLUMNS - 1) * GAP;
  const lines = breaches.length;
  const height = heightOf(screens, lines) + SCREEN_HEAD;
  const canvas: Canvas = { width, height, data: new Uint8Array(width * height * 4) };
  fill(canvas, 0, 0, width, height, GROUND);
  const marked = new Set(
    breaches.flatMap((breach) => breach.cards.map((id) => `${breach.screen}/${id}`)),
  );
  let y = MARGIN;
  drawText(canvas, title, MARGIN, y, 3, INK);
  y += SCREEN_HEAD;
  for (const { screen, drawn } of screens) {
    drawText(canvas, SCREEN_TITLES[screen.id], MARGIN, y, 3, INK);
    y += SCREEN_HEAD;
    for (const row of screen.rows) {
      drawText(canvas, `${row.title} (${row.cards.length})`, MARGIN, y, TEXT, FAINT);
      y += ROW_HEAD;
      row.cards.forEach((card: ScreenCard, index) => {
        const x = MARGIN + (index % COLUMNS) * (CELL_W + GAP);
        const top = y + Math.floor(index / COLUMNS) * (CELL_H + GAP);
        const one = drawn.get(card.id);
        if (one === undefined) fill(canvas, x, top, CELL_W, CARD_STILL.height, ICON);
        else blit(canvas, one, x, top);
        const bad = marked.has(`${screen.id}/${card.id}`);
        if (bad) fill(canvas, x, top + CARD_STILL.height, CELL_W, 4, ALARM);
        drawText(
          canvas,
          cut(card.label, 30),
          x,
          top + CARD_STILL.height + 6,
          TEXT,
          bad ? ALARM : INK,
        );
        drawText(
          canvas,
          cut(leadText(one), 30),
          x,
          top + CARD_STILL.height + 6 + LINE,
          TEXT,
          FAINT,
        );
        drawText(canvas, cut(card.id, 30), x, top + CARD_STILL.height + 6 + 2 * LINE, TEXT, FAINT);
      });
      y += Math.ceil(row.cards.length / COLUMNS) * (CELL_H + GAP);
    }
  }
  y += MARGIN;
  drawText(
    canvas,
    lines === 0 ? 'No breaches' : `${lines} breaches`,
    MARGIN,
    y,
    TEXT,
    lines === 0 ? INK : ALARM,
  );
  for (const breach of breaches) {
    y += LINE + 4;
    drawText(
      canvas,
      cut(`${breach.rule} ${breach.screen} ${breach.cards.join(' ')} ${breach.why}`, 250),
      MARGIN,
      y,
      TEXT,
      ALARM,
    );
  }
  return encodeSheet(canvas);
}
