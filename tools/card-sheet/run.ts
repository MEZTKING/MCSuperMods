/**
 * The contact sheet's command line (B1053): draws every card of the five screens through the
 * app's own code, checks ADR 0143 D8's P2, P3 and P5, prints the breaches and writes the sheet.
 *
 * @packageDocumentation
 */

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { artRecipeInfo, libraryExamples, libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import {
  type Breach,
  breachLine,
  checkScreen,
  type DrawnCard,
  drawScreen,
  nodeCodec,
  nodeDecodeUrl,
  ROW_SPAN,
  screens,
} from '../../app/test/components/ui/card-pictures-model.ts';
import { drawSheet, type SheetScreen } from './sheet.ts';

/** The usage line. */
export const USAGE = 'node tools/card-sheet/index.ts --out <file.png> [--title <words>]';

/** Parses `--out` and `--title`. */
export function parseArgs(args: readonly string[]): { out: string; title: string } | string {
  let out: string | undefined;
  let title = 'Card pictures';
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--out') out = value;
    else if (arg === '--title') title = value ?? title;
    else return `Unknown argument ${arg}. ${USAGE}`;
    i += 1;
  }
  return out === undefined ? `--out is needed. ${USAGE}` : { out, title };
}

/** Runs the tool; the exit code is 0 (breaches are printed, not failed on). */
export async function main(args: readonly string[]): Promise<number> {
  const parsed = parseArgs(args);
  if (typeof parsed === 'string') {
    console.error(parsed);
    return 2;
  }
  const target = builtInTargets[0]?.target;
  if (target === undefined) throw new Error('No target');
  const all = screens({ starters: libraryStarters, examples: libraryExamples, target });
  const sheet: SheetScreen[] = [];
  const breaches: Breach[] = [];
  for (const screen of all) {
    const rows = await drawScreen(screen, { target, codec: nodeCodec, decodeUrl: nodeDecodeUrl });
    const drawn = new Map<string, DrawnCard>();
    for (const card of rows.flat()) drawn.set(card.card.id, card);
    sheet.push({ screen, drawn });
    breaches.push(
      ...checkScreen(screen.id, rows, ROW_SPAN[screen.id], (recipe) => artRecipeInfo(recipe).drawn),
    );
  }
  const png = drawSheet(sheet, breaches, parsed.title);
  writeFileSync(resolve(parsed.out), png);
  const cards = sheet.reduce(
    (sum, one) => sum + one.screen.rows.flatMap((row) => row.cards).length,
    0,
  );
  console.log(
    `${cards} cards on ${sheet.length} screens; sheet ${png.length} bytes at ${parsed.out}`,
  );
  console.log(breaches.length === 0 ? 'No breaches.' : `${breaches.length} breaches:`);
  for (const breach of breaches) console.log(`  ${breachLine(breach)}`);
  return 0;
}
